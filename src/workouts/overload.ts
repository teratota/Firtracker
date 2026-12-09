/**
 * Surcharge progressive : à partir de la dernière séance d'un exercice, propose la charge
 * et les répétitions de la prochaine (double progression).
 *
 * Règle : on monte d'abord les répétitions dans une fourchette (3-6 en force, 8-12 sinon),
 * puis, quand toutes les séries de travail atteignent le haut de la fourchette, on ajoute
 * de la charge et on repart du bas. Fichier sans dépendance (testé par scripts/test-overload.ts).
 */

export type LoadKind = 'barre' | 'petit' | 'corps';

export interface PastSet {
  reps: number | null;
  weight_kg: number | null;
}

export interface Performance {
  date: string;
  sets: PastSet[];
}

export interface OverloadHint {
  /** « 3×8 à 60 kg » */
  last: string;
  /** Date de la dernière fois (AAAA-MM-JJ). */
  date: string;
  /** Proposition pour aujourd'hui, null s'il n'y a rien de sûr à proposer. */
  next: { reps: number; weight: number | null } | null;
  /** Phrase courte affichée sous l'exercice. */
  text: string;
  /** true quand on propose d'ajouter de la charge (mise en avant). */
  increase: boolean;
}

const fmtKg = (kg: number) => (Number.isInteger(kg) ? String(kg) : kg.toFixed(1).replace('.', ','));

/** Pas de charge : 2,5 kg à la barre ou à la machine, 1 kg aux haltères, kettlebell et poulie. */
export function loadStep(kind: LoadKind): number {
  return kind === 'barre' ? 2.5 : 1;
}

/** Résume une séance passée : « 3×8 à 60 kg », « 8, 8, 6 à 60 kg », « 3×12 ». */
export function describe(sets: PastSet[]): string {
  const work = workingSets(sets);
  if (!work.length) return '';
  const reps = work.map((s) => s.reps ?? 0);
  const same = reps.every((r) => r === reps[0]);
  const repsTxt = same ? `${work.length}×${reps[0]}` : reps.join(', ');
  const kg = work[0].weight_kg;
  return kg ? `${repsTxt} à ${fmtKg(kg)} kg` : repsTxt;
}

/** Séries de travail : celles à la charge la plus lourde (les échauffements plus légers sont ignorés). */
function workingSets(sets: PastSet[]): PastSet[] {
  const done = sets.filter((s) => (s.reps ?? 0) > 0);
  if (!done.length) return [];
  const top = Math.max(...done.map((s) => s.weight_kg ?? 0));
  return done.filter((s) => (s.weight_kg ?? 0) === top);
}

export function overloadHint(perf: Performance | null | undefined, kind: LoadKind): OverloadHint | null {
  if (!perf) return null;
  const work = workingSets(perf.sets);
  if (!work.length) return null;
  const last = describe(perf.sets);
  const kg = work[0].weight_kg && work[0].weight_kg > 0 ? work[0].weight_kg : null;
  const minReps = Math.min(...work.map((s) => s.reps ?? 0));
  const maxReps = Math.max(...work.map((s) => s.reps ?? 0));

  // Poids du corps (ou aucune charge notée) : une répétition de plus par série.
  if (kind === 'corps' || kg === null) {
    if (minReps >= 20) {
      return { last, date: perf.date, next: { reps: minReps, weight: null }, increase: true, text: `Tu dépasses 20 reps : ajoute du lest ou passe à une variante plus dure.` };
    }
    const reps = maxReps === minReps ? minReps + 1 : maxReps;
    return { last, date: perf.date, next: { reps, weight: null }, increase: false, text: `Vise ${reps} reps sur chaque série.` };
  }

  const strength = maxReps <= 6;
  const [low, high] = strength ? [3, 6] : [8, 12];
  if (minReps >= high) {
    const w = Math.round((kg + loadStep(kind)) * 10) / 10;
    return {
      last,
      date: perf.date,
      next: { reps: low + (strength ? 1 : 0), weight: w },
      increase: true,
      text: `Toutes les séries à ${high} reps : passe à ${fmtKg(w)} kg (${low + (strength ? 1 : 0)} reps).`,
    };
  }
  if (minReps < low - (strength ? 1 : 2)) {
    // Séance difficile : on garde la charge et on vise de nouveau le bas de la fourchette.
    return { last, date: perf.date, next: { reps: low, weight: kg }, increase: false, text: `Séance dure la dernière fois : garde ${fmtKg(kg)} kg et vise ${low} reps.` };
  }
  const reps = Math.min(high, Math.max(low, minReps + 1));
  return { last, date: perf.date, next: { reps, weight: kg }, increase: false, text: `Garde ${fmtKg(kg)} kg et vise ${reps} reps par série.` };
}
