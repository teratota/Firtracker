import { EXERCISES } from '../data/exercises';
import type { ExerciseDef, MuscleGroup } from '../data/exercises';
import { canDo, capWeight, HomeGym, readHomeGym } from '../data/homeGym';
import type { NewWorkoutSet } from '../types';

/**
 * Générateur de séance : objectif + zone + durée + matériel → liste d'exercices prête à l'emploi,
 * avec séries, répétitions et (si connu) la dernière charge utilisée.
 */

export type Goal = 'muscle' | 'force' | 'endurance' | 'seche';
export type Focus = 'full' | 'haut' | 'bas' | 'push' | 'pull' | 'abdos';
export type Gear = 'salle' | 'maison' | 'halteres' | 'pdc';

export const GOALS: { key: Goal; label: string; emoji: string; hint: string }[] = [
  { key: 'muscle', label: 'Prise de muscle', emoji: '💪', hint: '4 × 10, repos 90 s' },
  { key: 'force', label: 'Force', emoji: '🏋️', hint: '5 × 5, charges lourdes' },
  { key: 'endurance', label: 'Tonicité', emoji: '⚡', hint: '3 × 15, repos courts' },
  { key: 'seche', label: 'Brûler des calories', emoji: '🔥', hint: 'circuit + cardio' },
];

export const FOCUSES: { key: Focus; label: string }[] = [
  { key: 'full', label: 'Corps entier' },
  { key: 'haut', label: 'Haut du corps' },
  { key: 'bas', label: 'Jambes & fessiers' },
  { key: 'push', label: 'Pecs, épaules, triceps' },
  { key: 'pull', label: 'Dos & biceps' },
  { key: 'abdos', label: 'Abdos & gainage' },
];

export const GEARS: { key: Gear; label: string }[] = [
  { key: 'salle', label: 'Salle de sport' },
  { key: 'maison', label: '🏠 Mon matériel' },
  { key: 'halteres', label: 'Haltères à la maison' },
  { key: 'pdc', label: 'Sans matériel' },
];

export const DURATIONS = [20, 30, 45, 60];

/** Ordre des groupes musculaires pour chaque zone (le premier exercice est le plus « gros »). */
const PLAN: Record<Focus, MuscleGroup[]> = {
  full: ['Jambes', 'Pectoraux', 'Dos', 'Fessiers', 'Épaules', 'Abdos', 'Bras', 'Jambes'],
  haut: ['Pectoraux', 'Dos', 'Épaules', 'Pectoraux', 'Dos', 'Bras', 'Bras', 'Épaules'],
  bas: ['Jambes', 'Fessiers', 'Jambes', 'Jambes', 'Fessiers', 'Abdos', 'Jambes'],
  push: ['Pectoraux', 'Épaules', 'Pectoraux', 'Bras', 'Épaules', 'Pectoraux', 'Bras'],
  pull: ['Dos', 'Dos', 'Bras', 'Dos', 'Épaules', 'Bras', 'Abdos'],
  abdos: ['Abdos', 'Abdos', 'Abdos', 'Abdos', 'Abdos', 'Abdos'],
};

const GEAR_OK: Record<Gear, ExerciseDef['equipment'][]> = {
  salle: ['Barre', 'Haltères', 'Machine', 'Poulie', 'Poids du corps', 'Kettlebell', 'Autre'],
  maison: [],
  halteres: ['Haltères', 'Poids du corps', 'Kettlebell'],
  pdc: ['Poids du corps'],
};

const SCHEME: Record<Goal, { sets: number; reps: number; timedMin: number }> = {
  muscle: { sets: 4, reps: 10, timedMin: 1 },
  force: { sets: 5, reps: 5, timedMin: 1 },
  endurance: { sets: 3, reps: 15, timedMin: 1 },
  seche: { sets: 3, reps: 12, timedMin: 1 },
};

/** Minutes par exercice (séries + repos) selon l'objectif. */
const MIN_PER_EXERCISE: Record<Goal, number> = { muscle: 9, force: 11, endurance: 7, seche: 6 };

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GenOptions {
  goal: Goal;
  focus: Focus;
  minutes: number;
  gear: Gear;
  seed: number;
  /** Dernière charge connue pour un exercice (historique), pour pré-remplir les poids. */
  lastWeight?: (name: string) => number | null;
  /** Inventaire pour « Mon matériel » (lu dans les réglages si absent). */
  homeGym?: HomeGym;
  /** Exercices à écarter (journal des douleurs). */
  avoid?: (name: string) => boolean;
}

export interface GeneratedWorkout {
  title: string;
  category: 'Musculation' | 'Hybride';
  sets: NewWorkoutSet[];
}

export function generateWorkout(o: GenOptions): GeneratedWorkout {
  const rand = rng(o.seed);
  const allowed = new Set(GEAR_OK[o.gear]);
  const gym = o.gear === 'maison' ? o.homeGym ?? readHomeGym() : null;
  // Mouvements avancés (arraché, muscle-up…) : jamais proposés au hasard.
  // Mon matériel : uniquement les exercices faisables avec l'inventaire. Sans matériel : pas d'exercice lesté.
  const pool = EXERCISES.filter(
    (e) =>
      !e.advanced &&
      (gym ? canDo(e.name, gym) : allowed.has(e.equipment) && !(o.gear === 'pdc' && /lest/i.test(e.name))) &&
      !o.avoid?.(e.name)
  );
  const count = Math.max(3, Math.min(8, Math.round(o.minutes / MIN_PER_EXERCISE[o.goal])));
  const used = new Set<string>();
  const picked: ExerciseDef[] = [];

  const pickFrom = (group: MuscleGroup, heavyFirst: boolean) => {
    const candidates = pool.filter((e) => e.group === group && !used.has(e.name));
    if (!candidates.length) return;
    // Le premier exercice d'un groupe : de préférence un polyarticulaire (MET élevé).
    const sorted = candidates
      .map((e) => ({ e, r: rand() + (heavyFirst ? e.met / 4 : 0) }))
      .sort((a, b) => b.r - a.r);
    const e = sorted[0].e;
    used.add(e.name);
    picked.push(e);
  };

  const plan = PLAN[o.focus];
  const seen = new Set<MuscleGroup>();
  const cardioSlots = o.goal === 'seche' ? Math.max(1, Math.round(count / 3)) : 0;
  for (let i = 0; picked.length < count - cardioSlots && i < plan.length * 2; i++) {
    const g = plan[i % plan.length];
    pickFrom(g, !seen.has(g));
    seen.add(g);
  }
  // Brûler des calories : on intercale des exercices « cardio » (burpees, corde, swing…).
  if (cardioSlots) {
    const cardio = pool.filter((e) => e.group === 'Full body' || e.name === 'Mountain climbers');
    for (let k = 0; k < cardioSlots && cardio.length; k++) {
      const c = cardio.filter((e) => !used.has(e.name));
      if (!c.length) break;
      const e = c[Math.floor(rand() * c.length)];
      used.add(e.name);
      picked.splice(Math.min(picked.length, (k + 1) * 2 + k), 0, e);
    }
  }

  const sc = SCHEME[o.goal];
  const sets: NewWorkoutSet[] = [];
  for (const e of picked) {
    const nb = e.group === 'Abdos' || e.timed ? Math.min(3, sc.sets) : sc.sets;
    const reps =
      e.group === 'Abdos' ? Math.max(sc.reps, 15) : e.equipment === 'Poids du corps' && o.goal === 'force' ? 8 : sc.reps;
    const raw = e.equipment === 'Poids du corps' || e.timed ? null : o.lastWeight?.(e.name) ?? null;
    const w = gym ? capWeight(e.name, raw, gym) : raw;
    for (let n = 1; n <= nb; n++) {
      sets.push({
        exercise_name: e.name,
        set_number: n,
        reps: e.timed ? null : reps,
        weight_kg: w,
        distance_km: null,
        duration_minutes: e.timed ? sc.timedMin : null,
      });
    }
  }

  const focusLabel = FOCUSES.find((f) => f.key === o.focus)!.label;
  const goal = GOALS.find((g) => g.key === o.goal)!;
  return {
    title: `${goal.emoji} ${focusLabel} · ${o.minutes} min`,
    category: o.goal === 'seche' ? 'Hybride' : 'Musculation',
    sets,
  };
}
