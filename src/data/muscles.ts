import { GROUP_MUSCLES, GUIDES } from './exerciseGuides';
import { findExercise } from './exercises';

/**
 * Carte des muscles (vue de face + vue de dos) dessinée en SVG, sans dépendance :
 * buildBodySvg() renvoie le SVG avec chaque muscle coloré selon son niveau (0 → 1).
 */

export type Muscle =
  | 'pectoraux'
  | 'epaules'
  | 'biceps'
  | 'triceps'
  | 'avantbras'
  | 'abdos'
  | 'obliques'
  | 'quadriceps'
  | 'adducteurs'
  | 'ischios'
  | 'fessiers'
  | 'mollets'
  | 'dorsaux'
  | 'trapezes'
  | 'lombaires';

export const MUSCLE_LABELS: Record<Muscle, string> = {
  pectoraux: 'Pectoraux',
  epaules: 'Épaules',
  biceps: 'Biceps',
  triceps: 'Triceps',
  avantbras: 'Avant-bras',
  abdos: 'Abdominaux',
  obliques: 'Obliques',
  quadriceps: 'Quadriceps',
  adducteurs: 'Adducteurs',
  ischios: 'Ischio-jambiers',
  fessiers: 'Fessiers',
  mollets: 'Mollets',
  dorsaux: 'Grand dorsal',
  trapezes: 'Trapèzes',
  lombaires: 'Lombaires',
};

type Shape = { m: Muscle; d: string; mirror?: boolean };

/** Silhouette (identique de face et de dos), centrée sur x = 100. */
const SILHOUETTE = [
  'M100 6c-14 0-22 11-22 25s8 27 22 27 22-13 22-27-8-25-22-25z', // tête
  'M90 54h20v14H90z', // cou
  // tronc + bassin
  'M60 70c-12 2-20 10-20 24l6 0c0 0 6 70 14 106l-2 30c-2 10 0 20 4 26h76c4-6 6-16 4-26l-2-30c8-36 14-106 14-106l6 0c0-14-8-22-20-24z',
  // bras gauche
  'M40 86c-8 4-10 20-8 40l-6 46c-4 20-6 40-4 58l14 2c4-18 8-36 12-56l6-44c2-16 0-34-14-46z',
  // bras droit
  'M160 86c8 4 10 20 8 40l6 46c4 20 6 40 4 58l-14 2c-4-18-8-36-12-56l-6-44c-2-16 0-34 14-46z',
  // jambe gauche
  'M66 250c-6 30-6 60-2 82l2 54c0 4 2 8 8 8h10c4 0 6-4 6-8l2-56c2-24 6-52 8-80z',
  // jambe droite
  'M134 250c6 30 6 60 2 82l-2 54c0 4-2 8-8 8h-10c-4 0-6-4-6-8l-2-56c-2-24-6-52-8-80z',
];

const FRONT: Shape[] = [
  { m: 'trapezes', d: 'M90 64L70 74Q80 76 92 72Z', mirror: true },
  { m: 'epaules', d: 'M60 72Q42 76 40 98Q48 106 60 98Q64 84 70 76Z', mirror: true },
  { m: 'pectoraux', d: 'M98 78L72 78Q60 88 62 106Q78 118 98 112Z', mirror: true },
  { m: 'biceps', d: 'M41 104Q36 122 38 142Q46 150 54 142Q58 122 56 106Q48 100 41 104Z', mirror: true },
  { m: 'avantbras', d: 'M37 154Q30 178 30 206Q36 212 44 206Q52 180 54 156Q46 150 37 154Z', mirror: true },
  { m: 'obliques', d: 'M84 120Q70 124 68 160Q70 186 82 198Q86 160 84 120Z', mirror: true },
  { m: 'abdos', d: 'M88 118h10v22H88z M88 144h10v22H88z M88 170h10v24H88z', mirror: true },
  { m: 'quadriceps', d: 'M70 228Q60 264 66 304Q76 316 88 304Q96 266 95 236Q84 226 70 228Z', mirror: true },
  { m: 'adducteurs', d: 'M97 236Q93 262 94 286Q99 276 100 240Z', mirror: true },
  { m: 'mollets', d: 'M68 332Q64 360 70 386Q76 390 80 384Q84 356 81 334Z', mirror: true },
];

const BACK: Shape[] = [
  { m: 'trapezes', d: 'M100 60L76 76L88 98L100 128L112 98L124 76Z' },
  { m: 'epaules', d: 'M60 72Q42 76 40 98Q48 106 60 98Q64 84 72 76Z', mirror: true },
  { m: 'dorsaux', d: 'M86 102Q66 106 62 124Q68 160 90 184Q98 160 98 124Z', mirror: true },
  { m: 'triceps', d: 'M41 104Q36 122 38 142Q46 150 54 142Q58 122 56 106Q48 100 41 104Z', mirror: true },
  { m: 'avantbras', d: 'M37 154Q30 178 30 206Q36 212 44 206Q52 180 54 156Q46 150 37 154Z', mirror: true },
  { m: 'lombaires', d: 'M88 172Q100 178 112 172L112 206Q100 212 88 206Z' },
  { m: 'fessiers', d: 'M99 212Q76 208 68 228Q70 252 92 256Q100 250 99 232Z', mirror: true },
  { m: 'ischios', d: 'M69 262Q62 292 70 318Q80 322 90 316Q96 288 94 262Q82 256 69 262Z', mirror: true },
  { m: 'mollets', d: 'M68 330Q60 352 68 374Q76 382 84 372Q86 350 82 332Z', mirror: true },
];

export interface BodyColors {
  /** Silhouette. */
  base: string;
  /** Muscle non sollicité. */
  idle: string;
  /** Muscle très sollicité (niveau 1). */
  hot: string;
  /** Texte des légendes. */
  label: string;
}

const op = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;

function figure(shapes: Shape[], levels: Partial<Record<Muscle, number>>, c: BodyColors, dx: number) {
  const parts: string[] = [`<g transform="translate(${dx} 0)">`];
  for (const p of SILHOUETTE) parts.push(`<path d="${p}" fill="${c.base}"/>`);
  for (const s of shapes) {
    const lv = levels[s.m] ?? 0;
    const draw = (extra = '') =>
      `<path d="${s.d}"${extra} fill="${c.idle}"/>` +
      (lv > 0 ? `<path d="${s.d}"${extra} fill="${c.hot}" fill-opacity="${op(0.3 + lv * 0.7)}"/>` : '');
    parts.push(draw());
    if (s.mirror) parts.push(draw(' transform="translate(200 0) scale(-1 1)"'));
  }
  parts.push('</g>');
  return parts.join('');
}

/** SVG des deux vues côte à côte (viewBox 420 × 420). */
export function buildBodySvg(levels: Partial<Record<Muscle, number>>, c: BodyColors): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 424">` +
    figure(FRONT, levels, c, 0) +
    figure(BACK, levels, c, 220) +
    `<text x="100" y="418" font-size="14" text-anchor="middle" fill="${c.label}" font-family="sans-serif">Face</text>` +
    `<text x="320" y="418" font-size="14" text-anchor="middle" fill="${c.label}" font-family="sans-serif">Dos</text>` +
    `</svg>`
  );
}

/* ------------------------- Muscles d'un exercice / d'une séance ------------------------- */


export function musclesFor(name: string): { primary: Muscle[]; secondary: Muscle[] } {
  const def = findExercise(name);
  const guide = def ? GUIDES[def.name] : undefined;
  if (guide) return { primary: guide.primary, secondary: guide.secondary };
  if (def) return { primary: GROUP_MUSCLES[def.group] ?? [], secondary: [] };
  return { primary: [], secondary: [] };
}

/** Niveaux pour un seul exercice : muscles principaux pleins, secondaires atténués. */
export function exerciseLevels(name: string): Partial<Record<Muscle, number>> {
  const { primary, secondary } = musclesFor(name);
  const lv: Partial<Record<Muscle, number>> = {};
  for (const m of secondary) lv[m] = 0.35;
  for (const m of primary) lv[m] = 1;
  return lv;
}

/**
 * Charge par muscle sur une séance : 1 point par série en muscle principal, 0,4 en secondaire.
 * Renvoie les niveaux normalisés (0 → 1) et le nombre de séries « principales » par muscle.
 */
export function workoutMuscles(exerciseNames: string[]): {
  levels: Partial<Record<Muscle, number>>;
  ranking: { muscle: Muscle; sets: number; score: number }[];
} {
  const score = new Map<Muscle, number>();
  const sets = new Map<Muscle, number>();
  for (const n of exerciseNames) {
    const { primary, secondary } = musclesFor(n);
    for (const m of primary) {
      score.set(m, (score.get(m) ?? 0) + 1);
      sets.set(m, (sets.get(m) ?? 0) + 1);
    }
    for (const m of secondary) score.set(m, (score.get(m) ?? 0) + 0.4);
  }
  const max = Math.max(1, ...score.values());
  const levels: Partial<Record<Muscle, number>> = {};
  for (const [m, v] of score) levels[m] = Math.max(0.2, v / max);
  const ranking = [...score.entries()]
    .map(([muscle, v]) => ({ muscle, sets: sets.get(muscle) ?? 0, score: v }))
    .sort((a, b) => b.score - a.score);
  return { levels, ranking };
}
