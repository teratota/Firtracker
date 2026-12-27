/**
 * Analyse de technique à partir des points du corps détectés image par image (vue de profil ou de face) :
 * squelette lissé d'un côté du corps (le côté visible de profil, chaque côté séparément de face),
 * répétitions, phases, angles, vitesse de barre, contrôles notés et conseil.
 * Module pur (aucune dépendance React Native) : testé par scripts/test-form.ts.
 */
import { angle, derivative, fillGaps, fromVertical, median, percentile, smooth } from './geometry';
import type { P } from './geometry';

export type Joint = 'nose' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'heel' | 'toe';
export type Skel = Record<Joint, P>;
export type ExerciseId = 'press' | 'squat' | 'deadlift' | 'pushup' | 'bench' | 'pullup' | 'hipthrust' | 'curl';
export type Status = 'ok' | 'warn' | 'bad';
export type Side = 'left' | 'right';
export type View = 'profile' | 'front';

export interface InputFrame {
  t: number;
  uri: string;
  points: number[];
}

/** Indices ML Kit / BlazePose : [gauche, droite]. */
const LANDMARKS: Record<Joint, [number, number]> = {
  nose: [0, 0],
  shoulder: [11, 12],
  elbow: [13, 14],
  wrist: [15, 16],
  hip: [23, 24],
  knee: [25, 26],
  ankle: [27, 28],
  heel: [29, 30],
  toe: [31, 32],
};
export const JOINTS = Object.keys(LANDMARKS) as Joint[];

export const BONES: [Joint, Joint][] = [
  ['nose', 'shoulder'],
  ['shoulder', 'elbow'],
  ['elbow', 'wrist'],
  ['shoulder', 'hip'],
  ['hip', 'knee'],
  ['knee', 'ankle'],
  ['ankle', 'heel'],
  ['heel', 'toe'],
  ['ankle', 'toe'],
];

/**
 * Squelette complet ML Kit (33 points) : visage, deux bras avec mains, deux jambes avec pieds.
 * Indices dans le tableau à plat des points (× 4 : x, y, z, probabilité).
 */
export const FULL_BONES: [number, number][] = [
  // visage
  [0, 2], [2, 7], [0, 5], [5, 8], [9, 10],
  // buste
  [11, 12], [11, 23], [12, 24], [23, 24],
  // bras et mains (auriculaire, index, pouce)
  [11, 13], [13, 15], [15, 17], [15, 19], [17, 19], [15, 21],
  [12, 14], [14, 16], [16, 18], [16, 20], [18, 20], [16, 22],
  // jambes et pieds
  [23, 25], [25, 27], [27, 29], [29, 31], [27, 31],
  [24, 26], [26, 28], [28, 30], [30, 32], [28, 32],
];
/** Points côté gauche / droit (pour colorer le côté analysé). */
export const LEFT_POINTS = [1, 2, 3, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31];
export const RIGHT_POINTS = [4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32];
/** Indice ML Kit d'une articulation d'un côté. */
export const landmarkIndex = (j: Joint, side: Side) => LANDMARKS[j][side === 'left' ? 0 : 1];

const vis = (points: number[], i: number) => points[i * 4 + 3] ?? 0;

/**
 * Squelette d'un côté du corps ('avg' : moyenne des deux côtés quand ils sont fiables).
 * La détection est jugée sur les articulations utiles à l'exercice (`need`) : on peut ne filmer
 * que le haut du corps pour un curl.
 */
export function readSkeleton(points: number[], side: Side | 'avg' = 'avg', need: Joint[] = JOINTS): Skel | null {
  if (!points || points.length < 33 * 4) return null;
  const at = (i: number) => ({ x: points[i * 4], y: points[i * 4 + 1], v: points[i * 4 + 3] });
  const sk = {} as Skel;
  const conf: Partial<Record<Joint, number>> = {};
  for (const j of JOINTS) {
    const [l, r] = LANDMARKS[j];
    const a = at(l);
    const b = at(r);
    if (side === 'left' || side === 'right') {
      const c = side === 'left' ? a : b;
      sk[j] = { x: c.x, y: c.y };
      conf[j] = c.v;
    } else {
      if (a.v >= 0.5 && b.v >= 0.5) sk[j] = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      else sk[j] = a.v >= b.v ? { x: a.x, y: a.y } : { x: b.x, y: b.y };
      conf[j] = Math.max(a.v, b.v);
    }
  }
  const c = need.reduce((sum, j) => sum + (conf[j] ?? 0), 0) / Math.max(1, need.length);
  return c >= 0.5 ? sk : null;
}

/**
 * De face ou de profil : de face, la largeur des épaules est grande devant la hauteur du buste
 * (≈ 0,8–1) ; de profil, elle est presque nulle.
 */
export function detectView(frames: { points: number[] }[]): View {
  const ratios: number[] = [];
  for (const f of frames) {
    const p = f.points;
    if (!p || p.length < 33 * 4) continue;
    if (vis(p, 11) < 0.5 || vis(p, 12) < 0.5) continue;
    const sw = Math.abs(p[11 * 4] - p[12 * 4]);
    const mx = (p[11 * 4] + p[12 * 4]) / 2 - (p[23 * 4] + p[24 * 4]) / 2;
    const my = (p[11 * 4 + 1] + p[12 * 4 + 1]) / 2 - (p[23 * 4 + 1] + p[24 * 4 + 1]) / 2;
    const torso = Math.hypot(mx, my);
    if (torso > 1) ratios.push(sw / torso);
  }
  return ratios.length && median(ratios) > 0.45 ? 'front' : 'profile';
}

/** De profil : le côté tourné vers la caméra (z plus petit = plus près, et mieux vu). */
export function nearSide(frames: { points: number[] }[]): Side {
  let score = 0;
  for (const f of frames) {
    const p = f.points;
    if (!p || p.length < 33 * 4) continue;
    for (const [l, r] of [[11, 12], [13, 14], [15, 16], [23, 24], [25, 26], [27, 28]]) {
      score += (p[r * 4 + 2] - p[l * 4 + 2]) * 0.01 + (vis(p, l) - vis(p, r));
    }
  }
  return score >= 0 ? 'left' : 'right';
}

/* ----------------------------------------------------------------------------------------- */

export interface PhaseDef {
  key: 'dip' | 'conc' | 'hold' | 'ecc';
  label: string;
}

export interface Phase extends PhaseDef {
  start: number;
  end: number;
}

export interface RepCtx {
  sk: Skel[];
  t: number[];
  start: number;
  end: number;
  peak: number;
  dip: [number, number] | null;
  conc: [number, number];
  hold: [number, number];
  ecc: [number, number];
  facing: 1 | -1;
  pxPerM: number;
  midfootX: number;
  cm: (px: number) => number;
  lean: (i: number) => number;
  knee: (i: number) => number;
  hip: (i: number) => number;
  elbow: (i: number) => number;
  sec: (range: [number, number]) => number;
}

export interface CheckResult {
  id: string;
  label: string;
  joint: Joint;
  value: number;
  text: string;
  status: Status;
  /** Image à partir de laquelle le contrôle est connu (avant : « en attente »). */
  at: number;
  cue: string | null;
  weight: number;
}

interface CheckDef {
  id: string;
  label: string;
  joint: Joint;
  weight: number;
  /** Vues où le contrôle a un sens (par défaut : de profil seulement). */
  view?: View | 'both';
  run: (c: RepCtx) => { value: number; text: string; status: Status; at: number; cue: string } | null;
}

interface LiveDef {
  label: string;
  joint?: Joint;
  view?: View | 'both';
  value: (sk: Skel, c: LiveCtx) => string;
}

interface LiveCtx {
  facing: 1 | -1;
  midfootX: number;
  cm: (px: number) => number;
  ref: Skel;
}

export interface ExerciseDef {
  id: ExerciseId;
  label: string;
  emoji: string;
  hint: string;
  /** Signal des répétitions, en mètres. */
  signal: (sk: Skel, pxPerM: number) => number;
  signalLabel: string;
  /** Extrémité de repos du signal (départ et fin de chaque répétition). */
  rest: 'low' | 'high';
  /** Amplitude minimale d'une répétition (m). */
  minAmplitude: number;
  /** Point suivi comme « barre » (trajectoire et vitesse). */
  bar: Joint;
  /** La barre monte en allant vers l'extrémité de travail (développé, soulevé) ou en revenant au repos (squat, pompes). */
  upward: 'toWork' | 'toRest';
  phases: { dip?: string; conc: string; hold: string; ecc: string };
  depth: { label: string; value: (c: RepCtx) => number; unit: string };
  checks: CheckDef[];
  live: LiveDef[];
  goodCue: string;
  /** Distance nez–cheville rapportée à la taille, pour l'échelle (0,88 debout ; moins quand on est allongé). */
  bodyRatio?: number;
  /** Ligne « milieu du pied » utile pour cet exercice (debout, barre au-dessus des pieds). */
  midfoot?: boolean;
  /** Articulations qui doivent être vues pour analyser une image (par défaut : tout le corps). */
  need?: Joint[];
  /** De face : « bras » ou « jambe » pour nommer le côté dans les conseils. */
  limb?: 'bras' | 'jambe';
}

const r0 = (v: number) => Math.round(v);
const r1 = (v: number) => Math.round(v * 10) / 10;
const fr = (v: number, d = 1) => v.toFixed(d).replace('.', ',');
const grade = (v: number, ok: number, warn: number, higherIsBetter = false): Status =>
  higherIsBetter ? (v >= ok ? 'ok' : v >= warn ? 'warn' : 'bad') : v <= ok ? 'ok' : v <= warn ? 'warn' : 'bad';
const range = (a: number, b: number) => {
  const out: number[] = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
};
const maxOf = (ids: number[], f: (i: number) => number) => Math.max(...ids.map(f));
const minOf = (ids: number[], f: (i: number) => number) => Math.min(...ids.map(f));
const signedCm = (v: number, pos: string, neg: string) => (Math.abs(v) < 0.5 ? '0 cm' : `${fr(Math.abs(v), 0)} cm ${v > 0 ? pos : neg}`);

const tempoCheck = (ok: number, warn: number, cue: (v: string) => string): CheckDef => ({
  id: 'tempo',
  label: 'Temps de descente',
  joint: 'wrist',
  weight: 8,
  view: 'both',
  run: (c) => {
    const v = c.sec(c.ecc);
    if (c.ecc[1] - c.ecc[0] < 1) return null;
    return { value: v, text: `${fr(v)} s`, status: grade(v, ok, warn, true), at: c.ecc[1], cue: cue(fr(v)) };
  },
});

export const EXERCISES: Record<ExerciseId, ExerciseDef> = {
  press: {
    id: 'press',
    need: ['shoulder', 'elbow', 'wrist', 'hip'],
    limb: 'bras',
    midfoot: true,
    label: 'Développé militaire / push press',
    emoji: '🏋️',
    hint: 'Filme de profil, barre et corps entier dans le cadre.',
    signal: (sk, k) => (sk.shoulder.y - sk.wrist.y) / k,
    signalLabel: 'Barre vs épaule',
    rest: 'low',
    minAmplitude: 0.2,
    bar: 'wrist',
    upward: 'toWork',
    phases: { dip: 'Flexion', conc: 'Poussée', hold: 'Verrouillage', ecc: 'Descente' },
    depth: { label: 'Flexion (genou)', value: (c) => (c.dip ? minOf(range(c.dip[0], c.dip[1]), c.knee) : NaN), unit: '°' },
    checks: [
      {
        id: 'dipTorso',
        label: 'Buste vertical dans la flexion',
        joint: 'shoulder',
        weight: 12,
        run: (c) => {
          if (!c.dip) return null;
          const v = maxOf(range(c.dip[0], c.dip[1]), (i) => Math.abs(c.lean(i)));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 6, 12), at: c.dip[1], cue: 'Descends droit dans la flexion, buste vertical' };
        },
      },
      {
        id: 'dipDepth',
        label: 'Profondeur de flexion (genou)',
        joint: 'knee',
        weight: 10,
        run: (c) => {
          if (!c.dip) return null;
          const v = minOf(range(c.dip[0], c.dip[1]), c.knee);
          const status: Status = v >= 120 && v <= 158 ? 'ok' : v >= 105 && v <= 168 ? 'warn' : 'bad';
          const cue = v > 158 ? 'Flexion trop courte : plie un peu plus les genoux (130 à 150°)' : 'Flexion trop profonde : reste entre 130 et 150° au genou';
          return { value: v, text: `${r0(v)}°`, status, at: c.dip[1], cue };
        },
      },
      {
        id: 'lockout',
        view: 'both',
        label: 'Coudes verrouillés en haut',
        joint: 'elbow',
        weight: 16,
        run: (c) => {
          const v = maxOf(range(c.hold[0], c.hold[1]), c.elbow);
          return { value: v, text: `${r0(v)}°`, status: grade(v, 165, 155, true), at: c.hold[0], cue: `Verrouille complètement les coudes en haut (${r0(v)}° mesurés)` };
        },
      },
      {
        id: 'armVertical',
        label: 'Bras vertical en haut',
        joint: 'wrist',
        weight: 10,
        run: (c) => {
          const s = c.sk[c.peak];
          const v = Math.abs(fromVertical(s.shoulder, s.wrist, c.facing));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 8, 15), at: c.peak, cue: 'Bras à la verticale en haut : la barre finit au-dessus de la tête' };
        },
      },
      {
        id: 'barMidfoot',
        label: 'Barre au-dessus du milieu du pied',
        joint: 'wrist',
        weight: 14,
        run: (c) => {
          const v = c.cm((c.sk[c.peak].wrist.x - c.midfootX) * c.facing);
          return {
            value: v,
            text: signedCm(v, 'devant', 'derrière'),
            status: grade(Math.abs(v), 5, 10),
            at: c.peak,
            cue: v > 0 ? 'Barre trop en avant en haut : passe la tête sous la barre, au-dessus du milieu du pied' : 'Barre trop en arrière en haut : finis au-dessus du milieu du pied',
          };
        },
      },
      {
        id: 'leanBack',
        label: 'Pas de cambrure en haut',
        joint: 'hip',
        weight: 14,
        run: (c) => {
          const v = Math.max(0, maxOf(range(c.conc[0], c.hold[1]), (i) => -c.lean(i)));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 5, 10), at: c.hold[1], cue: 'Tu te cambres en poussant : serre fessiers et abdos' };
        },
      },
      {
        id: 'rack',
        label: 'Avant-bras verticaux au départ',
        joint: 'elbow',
        weight: 8,
        run: (c) => {
          const s = c.sk[c.start];
          const v = Math.abs(fromVertical(s.elbow, s.wrist, c.facing));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 12, 22), at: c.start, cue: 'Coudes sous la barre au départ : avant-bras verticaux' };
        },
      },
      tempoCheck(1.0, 0.6, (v) => `Descends plus lentement : ${v} s, vise 1 à 2 s`),
    ],
    live: [
      { label: 'Coude', joint: 'elbow', value: (s) => `${r0(angle(s.shoulder, s.elbow, s.wrist))}°` },
      { label: 'Buste', joint: 'shoulder', view: 'profile', value: (s, c) => `${r0(fromVertical(s.hip, s.shoulder, c.facing))}°` },
      { label: 'Hanches vs départ', joint: 'hip', value: (s, c) => `${r0(c.cm((s.hip.x - c.ref.hip.x) * c.facing) * 10)} mm` },
      { label: 'Genou', joint: 'knee', value: (s) => `${r0(angle(s.hip, s.knee, s.ankle))}°` },
      { label: 'Avant-bras / verticale', value: (s, c) => `${r0(Math.abs(fromVertical(s.elbow, s.wrist, c.facing)))}°` },
      { label: 'Barre vs milieu du pied', view: 'profile', value: (s, c) => signedCm(c.cm((s.wrist.x - c.midfootX) * c.facing), 'devant', 'derrière') },
      { label: 'Barre vs épaule', value: (s, c) => `${c.cm(s.shoulder.y - s.wrist.y) >= 0 ? '+' : '−'}${fr(Math.abs(c.cm(s.shoulder.y - s.wrist.y)), 0)} cm` },
    ],
    goodCue: 'Répétition propre : flexion, poussée et verrouillage dans la cible',
  },

  squat: {
    id: 'squat',
    need: ['shoulder', 'hip', 'knee', 'ankle'],
    limb: 'jambe',
    midfoot: true,
    label: 'Squat',
    emoji: '🦵',
    hint: 'Filme de profil, à hauteur de hanches, pieds visibles.',
    signal: (sk, k) => (sk.ankle.y - sk.hip.y) / k,
    signalLabel: 'Hauteur des hanches',
    rest: 'high',
    minAmplitude: 0.15,
    bar: 'shoulder',
    upward: 'toRest',
    phases: { ecc: 'Descente', hold: 'Bas', conc: 'Remontée' },
    depth: { label: 'Profondeur (genou)', value: (c) => minOf(range(c.start, c.end), c.knee), unit: '°' },
    checks: [
      {
        id: 'depth',
        view: 'both',
        label: 'Profondeur (hanches vs genoux)',
        joint: 'hip',
        weight: 20,
        run: (c) => {
          const s = c.sk[c.peak];
          const v = c.cm(s.hip.y - s.knee.y); // > 0 : hanches sous les genoux
          return {
            value: v,
            text: v >= 0 ? `${fr(v, 0)} cm sous le genou` : `${fr(-v, 0)} cm au-dessus`,
            status: grade(v, 0, -6, true),
            at: c.peak,
            cue: 'Descends plus bas : hanches au moins au niveau des genoux',
          };
        },
      },
      {
        id: 'chest',
        label: 'Poitrine haute en bas',
        joint: 'shoulder',
        weight: 14,
        run: (c) => {
          const v = c.lean(c.peak);
          return { value: v, text: `${r0(v)}°`, status: grade(v, 45, 55), at: c.peak, cue: 'Garde la poitrine haute en bas du mouvement' };
        },
      },
      {
        id: 'barMidfoot',
        label: 'Barre au-dessus du milieu du pied',
        joint: 'shoulder',
        weight: 14,
        run: (c) => {
          const v = maxOf(range(c.start, c.end), (i) => Math.abs(c.cm(c.sk[i].shoulder.x - c.midfootX)));
          return { value: v, text: `${fr(v, 0)} cm max`, status: grade(v, 6, 12), at: c.end, cue: 'Garde la barre au-dessus du milieu du pied tout du long' };
        },
      },
      {
        id: 'heels',
        label: 'Talons au sol',
        joint: 'ankle',
        weight: 10,
        run: (c) => {
          const y0 = c.sk[c.start].heel.y;
          const v = Math.max(0, maxOf(range(c.start, c.end), (i) => c.cm(y0 - c.sk[i].heel.y)));
          return { value: v, text: `${fr(v, 0)} cm`, status: grade(v, 2, 4), at: c.end, cue: 'Garde les talons au sol, poids sur le milieu du pied' };
        },
      },
      {
        id: 'hipsFirst',
        label: 'Hanches et épaules montent ensemble',
        joint: 'hip',
        weight: 12,
        run: (c) => {
          if (c.conc[1] - c.conc[0] < 2) return null;
          const mid = Math.round((c.conc[0] + c.conc[1]) / 2);
          const v = Math.max(0, maxOf(range(c.conc[0], mid), c.lean) - c.lean(c.conc[0]));
          return { value: v, text: `+${r0(v)}°`, status: grade(v, 8, 15), at: mid, cue: 'Les hanches remontent trop vite : pousse avec les jambes et le buste ensemble' };
        },
      },
      {
        id: 'lockout',
        label: 'Debout en haut',
        joint: 'knee',
        weight: 10,
        run: (c) => {
          const tail = range(Math.max(c.conc[0], c.end - Math.max(1, Math.round((c.end - c.start) * 0.2))), c.end);
          const v = Math.min(maxOf(tail, c.knee), maxOf(tail, c.hip));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 165, 155, true), at: c.end, cue: 'Termine debout : hanches et genoux tendus' };
        },
      },
      tempoCheck(1.0, 0.6, (v) => `Contrôle la descente : ${v} s, vise 1,5 à 2 s`),
    ],
    live: [
      { label: 'Genou', joint: 'knee', value: (s) => `${r0(angle(s.hip, s.knee, s.ankle))}°` },
      { label: 'Hanche', joint: 'hip', value: (s) => `${r0(angle(s.shoulder, s.hip, s.knee))}°` },
      { label: 'Buste', joint: 'shoulder', view: 'profile', value: (s, c) => `${r0(fromVertical(s.hip, s.shoulder, c.facing))}°` },
      { label: 'Hanches vs genoux', value: (s, c) => signedCm(c.cm(s.hip.y - s.knee.y), 'dessous', 'au-dessus') },
      { label: 'Barre vs milieu du pied', view: 'profile', value: (s, c) => signedCm(c.cm((s.shoulder.x - c.midfootX) * c.facing), 'devant', 'derrière') },
    ],
    goodCue: 'Belle répétition : profondeur, buste et équilibre dans la cible',
  },

  deadlift: {
    id: 'deadlift',
    need: ['shoulder', 'wrist', 'hip', 'knee', 'ankle'],
    limb: 'jambe',
    midfoot: true,
    label: 'Soulevé de terre',
    emoji: '🏗️',
    hint: 'Filme de profil, barre et pieds visibles.',
    signal: (sk, k) => (sk.ankle.y - sk.wrist.y) / k,
    signalLabel: 'Hauteur de barre',
    rest: 'low',
    minAmplitude: 0.25,
    bar: 'wrist',
    upward: 'toWork',
    phases: { conc: 'Tirage', hold: 'Verrouillage', ecc: 'Descente' },
    depth: { label: 'Hanche au départ', value: (c) => c.hip(c.conc[0]), unit: '°' },
    checks: [
      {
        id: 'barClose',
        label: 'Barre près des jambes',
        joint: 'wrist',
        weight: 18,
        run: (c) => {
          const v = maxOf(range(c.conc[0], c.conc[1]), (i) => Math.abs(c.cm(c.sk[i].wrist.x - c.midfootX)));
          return { value: v, text: `${fr(v, 0)} cm max`, status: grade(v, 6, 10), at: c.conc[1], cue: 'Garde la barre collée aux jambes pendant le tirage' };
        },
      },
      {
        id: 'hipsShoot',
        label: 'Hanches et épaules montent ensemble',
        joint: 'hip',
        weight: 18,
        run: (c) => {
          if (c.conc[1] - c.conc[0] < 2) return null;
          const i40 = Math.round(c.conc[0] + (c.conc[1] - c.conc[0]) * 0.4);
          const v = Math.max(0, maxOf(range(c.conc[0], i40), c.lean) - c.lean(c.conc[0]));
          return { value: v, text: `+${r0(v)}°`, status: grade(v, 5, 12), at: i40, cue: 'Les hanches montent avant les épaules : pousse le sol avec les jambes' };
        },
      },
      {
        id: 'lockout',
        label: 'Hanches verrouillées en haut',
        joint: 'hip',
        weight: 14,
        run: (c) => {
          const v = maxOf(range(c.hold[0], c.hold[1]), c.hip);
          return { value: v, text: `${r0(v)}°`, status: grade(v, 168, 158, true), at: c.hold[0], cue: 'Verrouille en haut : hanches tendues, fessiers serrés' };
        },
      },
      {
        id: 'leanBack',
        label: 'Pas de bascule en arrière',
        joint: 'shoulder',
        weight: 12,
        run: (c) => {
          const v = Math.max(0, maxOf(range(c.hold[0], c.hold[1]), (i) => -c.lean(i)));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 8, 15), at: c.hold[1], cue: 'Ne te penche pas en arrière en haut : reste gainé' };
        },
      },
      tempoCheck(0.8, 0.4, (v) => `Accompagne la barre à la descente (${v} s)`),
    ],
    live: [
      { label: 'Hanche', joint: 'hip', value: (s) => `${r0(angle(s.shoulder, s.hip, s.knee))}°` },
      { label: 'Genou', joint: 'knee', value: (s) => `${r0(angle(s.hip, s.knee, s.ankle))}°` },
      { label: 'Buste', joint: 'shoulder', view: 'profile', value: (s, c) => `${r0(fromVertical(s.hip, s.shoulder, c.facing))}°` },
      { label: 'Barre vs milieu du pied', view: 'profile', value: (s, c) => signedCm(c.cm((s.wrist.x - c.midfootX) * c.facing), 'devant', 'derrière') },
    ],
    goodCue: 'Belle répétition : barre près du corps et verrouillage propre',
  },

  pushup: {
    id: 'pushup',
    need: ['shoulder', 'elbow', 'wrist', 'hip', 'ankle'],
    limb: 'bras',
    label: 'Pompes',
    emoji: '💪',
    hint: 'Filme de profil, téléphone posé au sol.',
    signal: (sk, k) => (sk.ankle.y - sk.shoulder.y) / k,
    signalLabel: 'Hauteur des épaules',
    rest: 'high',
    minAmplitude: 0.08,
    bar: 'shoulder',
    upward: 'toRest',
    phases: { ecc: 'Descente', hold: 'Bas', conc: 'Poussée' },
    depth: { label: 'Coude en bas', value: (c) => minOf(range(c.start, c.end), c.elbow), unit: '°' },
    checks: [
      {
        id: 'depth',
        label: 'Amplitude (coudes)',
        joint: 'elbow',
        weight: 20,
        run: (c) => {
          const v = minOf(range(c.start, c.end), c.elbow);
          return { value: v, text: `${r0(v)}°`, status: grade(v, 95, 115), at: c.peak, cue: 'Descends plus bas : coudes à 90°, poitrine près du sol' };
        },
      },
      {
        id: 'bodyLine',
        label: 'Corps aligné',
        joint: 'hip',
        weight: 20,
        run: (c) => {
          const v = minOf(range(c.start, c.end), (i) => angle(c.sk[i].shoulder, c.sk[i].hip, c.sk[i].ankle));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 165, 155, true), at: c.end, cue: 'Gaine-toi : épaules, hanches et chevilles alignées' };
        },
      },
      {
        id: 'lockout',
        label: 'Bras tendus en haut',
        joint: 'elbow',
        weight: 10,
        run: (c) => {
          const tail = range(Math.max(c.conc[0], c.end - Math.max(1, Math.round((c.end - c.start) * 0.25))), c.end);
          const v = maxOf(tail, c.elbow);
          return { value: v, text: `${r0(v)}°`, status: grade(v, 160, 150, true), at: c.end, cue: 'Tends complètement les bras en haut' };
        },
      },
      tempoCheck(0.8, 0.5, (v) => `Descends plus lentement (${v} s)`),
    ],
    live: [
      { label: 'Coude', joint: 'elbow', value: (s) => `${r0(angle(s.shoulder, s.elbow, s.wrist))}°` },
      { label: 'Alignement', joint: 'hip', value: (s) => `${r0(angle(s.shoulder, s.hip, s.ankle))}°` },
    ],
    goodCue: 'Belle pompe : amplitude complète et corps gainé',
  },

  bench: {
    id: 'bench',
    need: ['shoulder', 'elbow', 'wrist', 'hip'],
    limb: 'bras',
    label: 'Développé couché',
    emoji: '🛏️',
    hint: 'Filme de profil, à hauteur du banc, barre et hanches visibles.',
    signal: (sk, k) => (sk.shoulder.y - sk.wrist.y) / k,
    signalLabel: 'Barre au-dessus des épaules',
    rest: 'high',
    minAmplitude: 0.15,
    bar: 'wrist',
    upward: 'toRest',
    bodyRatio: 0.72,
    phases: { ecc: 'Descente', hold: 'Poitrine', conc: 'Poussée' },
    depth: { label: 'Coude en bas', value: (c) => minOf(range(c.start, c.end), c.elbow), unit: '°' },
    checks: [
      {
        id: 'depth',
        label: 'Barre jusqu’à la poitrine',
        joint: 'elbow',
        weight: 18,
        run: (c) => {
          const v = minOf(range(c.start, c.end), c.elbow);
          return { value: v, text: `${r0(v)}°`, status: grade(v, 95, 110), at: c.peak, cue: 'Descends la barre jusqu’à toucher la poitrine' };
        },
      },
      {
        id: 'forearm',
        label: 'Avant-bras verticaux en bas',
        joint: 'wrist',
        weight: 14,
        run: (c) => {
          const s = c.sk[c.peak];
          const v = Math.abs(fromVertical(s.elbow, s.wrist, c.facing));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 12, 22), at: c.peak, cue: 'En bas, poignets au-dessus des coudes : avant-bras verticaux' };
        },
      },
      {
        id: 'touch',
        label: 'Barre sur le bas des pectoraux',
        joint: 'wrist',
        weight: 10,
        run: (c) => {
          const s = c.sk[c.peak];
          const dir = s.hip.x >= s.shoulder.x ? 1 : -1;
          const v = c.cm((s.wrist.x - s.shoulder.x) * dir); // > 0 : vers le bassin
          const status: Status = v >= 3 && v <= 18 ? 'ok' : v >= -2 && v <= 24 ? 'warn' : 'bad';
          return {
            value: v,
            text: signedCm(v, 'vers le bassin', 'vers la tête'),
            status,
            at: c.peak,
            cue: v < 3 ? 'Touche plus bas, sur le bas des pectoraux (pas vers le cou)' : 'Touche un peu plus haut : bas des pectoraux, pas le ventre',
          };
        },
      },
      {
        id: 'hips',
        view: 'both',
        label: 'Fessiers sur le banc',
        joint: 'hip',
        weight: 14,
        run: (c) => {
          const y0 = c.sk[c.start].hip.y;
          const v = Math.max(0, maxOf(range(c.start, c.end), (i) => c.cm(y0 - c.sk[i].hip.y)));
          return { value: v, text: `${fr(v, 0)} cm`, status: grade(v, 2, 4), at: c.end, cue: 'Garde les fessiers collés au banc en poussant' };
        },
      },
      {
        id: 'lockout',
        view: 'both',
        label: 'Bras tendus en haut',
        joint: 'elbow',
        weight: 12,
        run: (c) => {
          const tail = range(Math.max(c.conc[0], c.end - Math.max(1, Math.round((c.end - c.start) * 0.2))), c.end);
          const v = maxOf(tail, c.elbow);
          return { value: v, text: `${r0(v)}°`, status: grade(v, 160, 150, true), at: c.end, cue: 'Tends complètement les bras en haut' };
        },
      },
      tempoCheck(1.0, 0.6, (v) => `Contrôle la descente : ${v} s, vise 1 à 2 s`),
    ],
    live: [
      { label: 'Coude', joint: 'elbow', value: (s) => `${r0(angle(s.shoulder, s.elbow, s.wrist))}°` },
      { label: 'Avant-bras / verticale', joint: 'wrist', value: (s, c) => `${r0(Math.abs(fromVertical(s.elbow, s.wrist, c.facing)))}°` },
      { label: 'Fessiers vs départ', joint: 'hip', value: (s, c) => signedCm(c.cm(c.ref.hip.y - s.hip.y), 'levés', 'plus bas') },
      { label: 'Barre au-dessus des épaules', value: (s, c) => `${fr(Math.max(0, c.cm(s.shoulder.y - s.wrist.y)), 0)} cm` },
    ],
    goodCue: 'Belle répétition : barre à la poitrine, fessiers posés et bras verrouillés',
  },

  pullup: {
    id: 'pullup',
    need: ['nose', 'shoulder', 'elbow', 'wrist', 'hip'],
    limb: 'bras',
    label: 'Tractions',
    emoji: '🧗',
    hint: 'Filme de profil ou de face, mains et pieds dans le cadre.',
    signal: (sk, k) => (sk.wrist.y - sk.nose.y) / k,
    signalLabel: 'Tête vs barre',
    rest: 'low',
    minAmplitude: 0.2,
    bar: 'shoulder',
    upward: 'toWork',
    phases: { conc: 'Tirage', hold: 'Haut', ecc: 'Descente' },
    depth: { label: 'Menton vs barre', value: (c) => c.cm(c.sk[c.peak].wrist.y - c.sk[c.peak].nose.y) - 6, unit: ' cm' },
    checks: [
      {
        id: 'chin',
        view: 'both',
        label: 'Menton au-dessus de la barre',
        joint: 'wrist',
        weight: 24,
        run: (c) => {
          const s = c.sk[c.peak];
          const v = c.cm(s.wrist.y - s.nose.y) - 6; // menton ≈ 6 cm sous le nez
          return {
            value: v,
            text: v >= 0 ? `${fr(v, 0)} cm au-dessus` : `${fr(-v, 0)} cm en dessous`,
            status: grade(v, 0, -8, true),
            at: c.peak,
            cue: 'Monte plus haut : menton au-dessus de la barre',
          };
        },
      },
      {
        id: 'extension',
        view: 'both',
        label: 'Bras tendus en bas',
        joint: 'elbow',
        weight: 18,
        run: (c) => {
          const head = range(c.start, Math.min(c.conc[1], c.start + 1));
          const tail = range(Math.max(c.ecc[0], c.end - 1), c.end);
          const v = Math.min(maxOf(head, c.elbow), maxOf(tail, c.elbow));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 155, 140, true), at: c.end, cue: 'Redescends bras tendus entre chaque répétition' };
        },
      },
      {
        id: 'swing',
        view: 'both',
        label: 'Pas de balancement',
        joint: 'hip',
        weight: 14,
        run: (c) => {
          const xs = range(c.start, c.end).map((i) => c.sk[i].hip.x);
          const v = c.cm(Math.max(...xs) - Math.min(...xs));
          return { value: v, text: `${fr(v, 0)} cm`, status: grade(v, 10, 20), at: c.end, cue: 'Évite de te balancer : gaine-toi, jambes serrées' };
        },
      },
      {
        id: 'kip',
        label: 'Pas d’élan des jambes',
        joint: 'knee',
        weight: 10,
        run: (c) => {
          const k0 = c.knee(c.start);
          const v = Math.max(0, k0 - minOf(range(c.conc[0], c.conc[1]), c.knee));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 25, 45), at: c.conc[1], cue: 'Tire avec le dos, sans donner d’élan avec les genoux' };
        },
      },
      tempoCheck(1.0, 0.5, (v) => `Contrôle la descente : ${v} s, vise 1 à 2 s`),
    ],
    live: [
      { label: 'Coude', joint: 'elbow', value: (s) => `${r0(angle(s.shoulder, s.elbow, s.wrist))}°` },
      { label: 'Menton vs barre', joint: 'nose', value: (s, c) => signedCm(c.cm(s.wrist.y - s.nose.y) - 6, 'au-dessus', 'en dessous') },
      { label: 'Hanches vs départ', joint: 'hip', value: (s, c) => `${fr(Math.abs(c.cm(s.hip.x - c.ref.hip.x)), 0)} cm` },
    ],
    goodCue: 'Belle traction : menton au-dessus de la barre et bras tendus en bas',
  },

  hipthrust: {
    id: 'hipthrust',
    need: ['shoulder', 'hip', 'knee', 'ankle'],
    limb: 'jambe',
    label: 'Hip thrust',
    emoji: '🍑',
    hint: 'Filme de profil, à hauteur du banc, épaules et pieds visibles.',
    signal: (sk, k) => (sk.ankle.y - sk.hip.y) / k,
    signalLabel: 'Hauteur des hanches',
    rest: 'low',
    minAmplitude: 0.12,
    bar: 'hip',
    upward: 'toWork',
    bodyRatio: 0.72,
    phases: { conc: 'Montée', hold: 'Contraction', ecc: 'Descente' },
    depth: { label: 'Hanche en haut', value: (c) => maxOf(range(c.hold[0], c.hold[1]), c.hip), unit: '°' },
    checks: [
      {
        id: 'lockout',
        label: 'Hanches tendues en haut',
        joint: 'hip',
        weight: 22,
        run: (c) => {
          const v = maxOf(range(c.hold[0], c.hold[1]), c.hip);
          return { value: v, text: `${r0(v)}°`, status: grade(v, 168, 158, true), at: c.hold[0], cue: 'Monte jusqu’à aligner épaules, hanches et genoux, fessiers serrés' };
        },
      },
      {
        id: 'arch',
        label: 'Pas de cambrure en haut',
        joint: 'shoulder',
        weight: 12,
        run: (c) => {
          const v = maxOf(range(c.hold[0], c.hold[1]), (i) => {
            const { shoulder: S, hip: H, knee: K } = c.sk[i];
            if (Math.abs(K.x - S.x) < 1) return 0;
            const yLine = S.y + ((K.y - S.y) * (H.x - S.x)) / (K.x - S.x);
            return c.cm(yLine - H.y); // > 0 : hanches au-dessus de la ligne épaules–genoux
          });
          return { value: v, text: `${fr(Math.max(0, v), 0)} cm`, status: grade(v, 3, 6), at: c.hold[1], cue: 'Ne cambre pas en haut : menton rentré, côtes basses, bassin en rétroversion' };
        },
      },
      {
        id: 'shin',
        label: 'Tibias verticaux en haut',
        joint: 'knee',
        weight: 14,
        run: (c) => {
          const s = c.sk[c.peak];
          const dir = s.knee.x >= s.hip.x ? 1 : -1;
          const v = (Math.atan2((s.knee.x - s.ankle.x) * dir, Math.max(1, s.ankle.y - s.knee.y)) * 180) / Math.PI; // > 0 : pieds trop près
          return {
            value: v,
            text: `${r0(Math.abs(v))}°`,
            status: grade(Math.abs(v), 10, 18),
            at: c.peak,
            cue: v > 0 ? 'Éloigne un peu les pieds : tibias verticaux en haut' : 'Rapproche un peu les pieds : tibias verticaux en haut',
          };
        },
      },
      {
        id: 'pause',
        view: 'both',
        label: 'Pause en haut',
        joint: 'hip',
        weight: 10,
        run: (c) => {
          const v = c.sec(c.hold);
          return { value: v, text: `${fr(v)} s`, status: grade(v, 0.5, 0.2, true), at: c.hold[1], cue: 'Marque une pause d’une seconde en haut, fessiers contractés' };
        },
      },
      tempoCheck(0.8, 0.4, (v) => `Contrôle la descente (${v} s)`),
    ],
    live: [
      { label: 'Hanche', joint: 'hip', value: (s) => `${r0(angle(s.shoulder, s.hip, s.knee))}°` },
      { label: 'Genou', joint: 'knee', value: (s) => `${r0(angle(s.hip, s.knee, s.ankle))}°` },
      { label: 'Hanches au-dessus des pieds', value: (s, c) => `${fr(Math.max(0, c.cm(s.ankle.y - s.hip.y)), 0)} cm` },
    ],
    goodCue: 'Belle répétition : extension complète et pause en haut',
  },
  curl: {
    id: 'curl',
    need: ['shoulder', 'elbow', 'wrist', 'hip'],
    limb: 'bras',
    label: 'Curl biceps',
    emoji: '🦾',
    hint: 'De face (les deux bras) ou de profil, au moins le haut du corps dans le cadre.',
    signal: (sk, k) => (sk.elbow.y - sk.wrist.y) / k,
    signalLabel: 'Main vs coude',
    rest: 'low',
    minAmplitude: 0.15,
    bar: 'wrist',
    upward: 'toWork',
    phases: { conc: 'Montée', hold: 'Contraction', ecc: 'Descente' },
    depth: { label: 'Coude en haut', value: (c) => minOf(range(c.start, c.end), c.elbow), unit: '°' },
    checks: [
      {
        id: 'top',
        view: 'both',
        label: 'Amplitude en haut',
        joint: 'elbow',
        weight: 16,
        run: (c) => {
          const v = minOf(range(c.start, c.end), c.elbow);
          return { value: v, text: `${r0(v)}°`, status: grade(v, 60, 75), at: c.peak, cue: 'Monte plus haut : plie complètement le coude' };
        },
      },
      {
        id: 'bottom',
        view: 'both',
        label: 'Bras tendus en bas',
        joint: 'elbow',
        weight: 16,
        run: (c) => {
          const head = range(c.start, Math.min(c.conc[1], c.start + 1));
          const tail = range(Math.max(c.ecc[0], c.end - 1), c.end);
          const v = Math.min(maxOf(head, c.elbow), maxOf(tail, c.elbow));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 150, 135, true), at: c.end, cue: 'Redescends jusqu’à tendre le bras entre chaque répétition' };
        },
      },
      {
        id: 'elbowFixed',
        view: 'both',
        label: 'Coudes fixes, près du corps',
        joint: 'shoulder',
        weight: 16,
        run: (c) => {
          const x0 = c.sk[c.start].elbow.x - c.sk[c.start].shoulder.x;
          const v = maxOf(range(c.start, c.end), (i) => Math.abs(c.cm(c.sk[i].elbow.x - c.sk[i].shoulder.x - x0)));
          return { value: v, text: `${fr(v, 0)} cm`, status: grade(v, 6, 10), at: c.peak, cue: 'Garde les coudes collés au corps : ils ne doivent pas avancer' };
        },
      },
      {
        id: 'swing',
        label: 'Buste immobile',
        joint: 'hip',
        weight: 16,
        run: (c) => {
          const l0 = c.lean(c.start);
          const v = maxOf(range(c.start, c.end), (i) => Math.abs(c.lean(i) - l0));
          return { value: v, text: `${r0(v)}°`, status: grade(v, 5, 10), at: c.peak, cue: 'Ne balance pas le buste : allège la charge si besoin' };
        },
      },
      {
        id: 'shoulderUp',
        label: 'Épaule basse',
        joint: 'shoulder',
        weight: 12,
        view: 'front',
        run: (c) => {
          const y0 = c.sk[c.start].shoulder.y;
          const v = Math.max(0, maxOf(range(c.start, c.end), (i) => c.cm(y0 - c.sk[i].shoulder.y)));
          return { value: v, text: `${fr(v, 0)} cm`, status: grade(v, 3, 6), at: c.peak, cue: 'Garde l’épaule basse : ne la hausse pas pour monter la charge' };
        },
      },
      tempoCheck(1.0, 0.6, (v) => `Contrôle la descente : ${v} s, vise 1,5 à 2 s`),
    ],
    live: [
      { label: 'Coude', joint: 'elbow', value: (s) => `${r0(angle(s.shoulder, s.elbow, s.wrist))}°` },
      { label: 'Buste', joint: 'hip', view: 'profile', value: (s, c) => `${r0(fromVertical(s.hip, s.shoulder, c.facing))}°` },
      { label: 'Coude vs départ', value: (s, c) => `${fr(Math.abs(c.cm(s.elbow.x - s.shoulder.x - (c.ref.elbow.x - c.ref.shoulder.x))), 0)} cm` },
    ],
    goodCue: 'Beau curl : amplitude complète, coudes fixes et buste immobile',
  },
};

export const EXERCISE_LIST: ExerciseDef[] = [
  EXERCISES.press,
  EXERCISES.squat,
  EXERCISES.deadlift,
  EXERCISES.bench,
  EXERCISES.pullup,
  EXERCISES.hipthrust,
  EXERCISES.curl,
  EXERCISES.pushup,
];

/* ----------------------------------------------------------------------------------------- */

export interface RepResult {
  index: number;
  start: number;
  end: number;
  peak: number;
  phases: Phase[];
  depth: number;
  /** Vitesse de barre en phase de poussée (m/s). */
  peakSpeed: number;
  meanSpeed: number;
  concTime: number;
  holdTime: number;
  eccTime: number;
  /** Perte de vitesse max par rapport à la 1re répétition (%), null pour la 1re. */
  speedLoss: number | null;
  checks: CheckResult[];
  score: number;
  cue: { text: string; status: Status };
  /** Côté analysé (de face, chaque bras ou jambe séparément). */
  side: Side | null;
}

export interface FrameData {
  t: number;
  uri: string;
  detected: boolean;
  sk: Skel;
  /** Points ML Kit bruts de l'image (33 × [x, y, z, probabilité]) pour dessiner le squelette complet. */
  points: number[];
  signal: number;
  /** Vitesse verticale de la barre (m/s, positive vers le haut). */
  speed: number;
  rep: number | null;
  phase: Phase | null;
}

export interface Analysis {
  exercise: ExerciseId;
  view: View;
  /** Côté principal analysé. */
  side: Side | null;
  width: number;
  height: number;
  facing: 1 | -1;
  pxPerM: number;
  midfootX: number;
  frames: FrameData[];
  reps: RepResult[];
  averageScore: number;
}

/** Répétitions : excursions du signal vers l'extrémité de travail puis retour (hystérésis). */
export function detectReps(signal: number[], rest: 'low' | 'high', minAmplitude: number): { start: number; end: number; peak: number }[] {
  if (signal.length < 3) return [];
  const lo = percentile(signal, 3);
  const hi = percentile(signal, 97);
  const amp = hi - lo;
  if (amp < minAmplitude) return [];
  const work = signal.map((v) => (rest === 'low' ? (v - lo) / amp : (hi - v) / amp));
  const reps: { start: number; end: number; peak: number }[] = [];
  let i = 0;
  while (i < work.length) {
    if (work[i] < 0.6) {
      i++;
      continue;
    }
    let peak = i;
    let j = i;
    while (j < work.length && work[j] >= 0.2) {
      if (work[j] > work[peak]) peak = j;
      j++;
    }
    let s = i;
    const floor = reps.length ? reps[reps.length - 1].end : 0;
    while (s > floor && work[s - 1] >= 0.15 && work[s - 1] < work[s] + 0.05) s--;
    if (s > floor) s--; // inclut l'image de départ (au repos)
    const end = Math.min(work.length - 1, j);
    reps.push({ start: s, end, peak });
    i = j + 1;
  }
  return reps;
}

interface SideResult {
  side: Side | null;
  raw: (Skel | null)[];
  sk: Skel[];
  signal: number[];
  speed: number[];
  reps: RepResult[];
  facing: 1 | -1;
  pxPerM: number;
  midfootX: number;
  amplitude: number;
}

/** Analyse d'un côté du corps (ou de la moyenne des deux) sur toute la vidéo. */
function analyzeSide(
  input: { width: number; height: number; frames: InputFrame[] },
  def: ExerciseDef,
  heightCm: number | null,
  side: Side | 'avg',
  view: View
): SideResult {
  const need = def.need ?? JOINTS;
  const raw = input.frames.map((f) => readSkeleton(f.points, side, need));
  const detected = raw.filter(Boolean).length;
  if (detected < Math.max(5, raw.length * 0.4)) {
    throw new Error('Personne mal détectée : place-toi bien dans le cadre (le haut du corps au moins), avec assez de lumière.');
  }
  const t = input.frames.map((f) => f.t);
  const fps = t.length > 1 ? (1000 * (t.length - 1)) / Math.max(1, t[t.length - 1] - t[0]) : 10;
  const win = fps > 14 ? 5 : 3;

  // Lissage de chaque coordonnée (trous comblés par interpolation).
  const series = {} as Record<Joint, { x: number[]; y: number[] }>;
  for (const j of JOINTS) {
    series[j] = {
      x: smooth(fillGaps(raw.map((s) => (s ? s[j].x : null))), win),
      y: smooth(fillGaps(raw.map((s) => (s ? s[j].y : null))), win),
    };
  }
  const sk: Skel[] = raw.map((_, i) => {
    const s = {} as Skel;
    for (const j of JOINTS) s[j] = { x: series[j].x[i], y: series[j].y[i] };
    return s;
  });

  const facing: 1 | -1 = view === 'front' ? 1 : median(sk.map((s) => s.toe.x - s.heel.x)) >= 0 ? 1 : -1;
  const heightM = heightCm && heightCm > 100 && heightCm < 230 ? heightCm / 100 : 1.75;
  // Échelle : nez–chevilles quand les pieds sont dans le cadre, sinon longueur du buste (épaule–hanche ≈ 0,29 × taille).
  const ankleIdx = side === 'right' ? 28 : 27;
  const feetSeen = input.frames.filter((f) => f.points.length >= 33 * 4 && Math.max(vis(f.points, ankleIdx), side === 'avg' ? vis(f.points, 28) : 0) >= 0.6).length;
  let pxPerM: number;
  if (feetSeen >= input.frames.length * 0.5) {
    const bodyPx = percentile(sk.map((s) => Math.hypot(s.nose.x - s.ankle.x, s.nose.y - s.ankle.y)), 85);
    pxPerM = Math.max(1, bodyPx / (def.bodyRatio ?? 0.88) / heightM);
  } else {
    const torsoPx = percentile(sk.filter((_, i) => raw[i]).map((s) => Math.hypot(s.shoulder.x - s.hip.x, s.shoulder.y - s.hip.y)), 85);
    pxPerM = Math.max(1, torsoPx / 0.29 / heightM);
  }
  const midfootX = median(sk.map((s) => (s.heel.x + s.toe.x) / 2));
  const cm = (px: number) => (px / pxPerM) * 100;

  const signal = sk.map((s) => def.signal(s, pxPerM));
  const barUp = sk.map((s) => -s[def.bar].y / pxPerM);
  const speed = smooth(derivative(barUp, t), 3);

  const lean = (i: number) => fromVertical(sk[i].hip, sk[i].shoulder, facing);
  const knee = (i: number) => angle(sk[i].hip, sk[i].knee, sk[i].ankle);
  const hip = (i: number) => angle(sk[i].shoulder, sk[i].hip, sk[i].knee);
  const elbow = (i: number) => angle(sk[i].shoulder, sk[i].elbow, sk[i].wrist);
  const sec = (r: [number, number]) => Math.max(0, (t[r[1]] - t[r[0]]) / 1000);
  const standingKnee = percentile(sk.map((_, i) => knee(i)), 90);

  const rawReps = detectReps(signal, def.rest, def.minAmplitude);
  const lo = percentile(signal, 3);
  const hi = percentile(signal, 97);
  const work = (i: number) => (def.rest === 'low' ? (signal[i] - lo) / (hi - lo) : (hi - signal[i]) / (hi - lo));
  const checkDefs = def.checks.filter((c) => (c.view ?? 'profile') === 'both' || (c.view ?? 'profile') === view);

  const reps: RepResult[] = [];
  let prevEnd = 0;
  for (const r of rawReps) {
    let start = r.start;
    // Zone de travail : autour du point extrême, tant que le signal reste proche du maximum.
    let h0 = r.peak;
    let h1 = r.peak;
    const top = work(r.peak);
    while (h0 > start && work(h0 - 1) >= top - 0.08) h0--;
    while (h1 < r.end && work(h1 + 1) >= top - 0.08) h1++;

    // Push press : flexion des genoux juste avant que la barre ne quitte les épaules (de profil).
    let dip: [number, number] | null = null;
    let concStart = start;
    if (def.phases.dip && view === 'profile') {
      const from = Math.max(prevEnd, start - Math.round(fps * 1.5));
      const to = Math.min(h0, start + Math.round(fps * 0.4));
      let k = from;
      for (let i = from; i <= to; i++) if (knee(i) < knee(k)) k = i;
      if (knee(k) < standingKnee - 8) {
        let d = k;
        while (d > from && knee(d - 1) < standingKnee - 3) d--;
        dip = [d, k];
        start = Math.min(start, d);
        concStart = k;
      }
    }

    const toWork = def.upward === 'toWork';
    const conc: [number, number] = toWork ? [concStart, h0] : [h1, r.end];
    const ecc: [number, number] = toWork ? [h1, r.end] : [start, h0];
    const hold: [number, number] = [h0, h1];
    const phases: Phase[] = [];
    const add = (key: Phase['key'], label: string | undefined, a: number, b: number) => {
      if (label && b >= a) phases.push({ key, label, start: a, end: b });
    };
    if (dip) add('dip', def.phases.dip, dip[0], dip[1]);
    if (toWork) {
      add('conc', def.phases.conc, conc[0], conc[1]);
      add('hold', def.phases.hold, hold[0], hold[1]);
      add('ecc', def.phases.ecc, ecc[0], ecc[1]);
    } else {
      add('ecc', def.phases.ecc, ecc[0], ecc[1]);
      add('hold', def.phases.hold, hold[0], hold[1]);
      add('conc', def.phases.conc, conc[0], conc[1]);
    }

    const ctx: RepCtx = {
      sk, t, start, end: r.end, peak: r.peak, dip, conc, hold, ecc, facing, pxPerM, midfootX, cm, lean, knee, hip, elbow, sec,
    };
    const checks: CheckResult[] = [];
    for (const c of checkDefs) {
      const res = c.run(ctx);
      if (!res || !Number.isFinite(res.value)) continue;
      checks.push({
        id: c.id,
        label: c.label,
        joint: c.joint,
        weight: c.weight,
        value: res.value,
        text: res.text,
        status: res.status,
        at: Math.max(start, Math.min(r.end, res.at)),
        cue: res.status === 'ok' ? null : res.cue,
      });
    }
    const credit = { ok: 1, warn: 0.6, bad: 0.15 } as const;
    const wSum = checks.reduce((sum, c) => sum + c.weight, 0);
    const score = wSum ? Math.round((100 * checks.reduce((sum, c) => sum + c.weight * credit[c.status], 0)) / wSum) : 0;
    const worst = [...checks]
      .filter((c) => c.status !== 'ok')
      .sort((a, b) => (a.status === b.status ? b.weight - a.weight : a.status === 'bad' ? -1 : 1))[0];

    const concIdx = range(conc[0], conc[1]);
    const upSpeeds = concIdx.map((i) => speed[i]);
    const peakSpeed = Math.max(0, ...upSpeeds);
    const concTime = sec(conc);
    const dist = Math.max(0, barUp[conc[1]] - barUp[conc[0]]);
    const meanSpeed = concTime > 0 ? dist / concTime : 0;

    reps.push({
      index: reps.length,
      start,
      end: r.end,
      peak: r.peak,
      phases,
      depth: def.depth.value(ctx),
      peakSpeed: r1(peakSpeed * 100) / 100,
      meanSpeed: r1(meanSpeed * 100) / 100,
      concTime: r1(concTime),
      holdTime: r1(sec(hold)),
      eccTime: r1(sec(ecc)),
      speedLoss: null,
      checks,
      score,
      cue: worst ? { text: worst.cue!, status: worst.status } : { text: def.goodCue, status: 'ok' },
      side: side === 'avg' ? null : side,
    });
    prevEnd = r.end;
  }
  return { side: side === 'avg' ? null : side, raw, sk, signal, speed, reps, facing, pxPerM, midfootX, amplitude: hi - lo };
}

export function analyzePoses(
  input: { width: number; height: number; frames: InputFrame[] },
  exercise: ExerciseId,
  heightCm: number | null
): Analysis {
  const def = EXERCISES[exercise];
  const view = detectView(input.frames);
  let results: SideResult[] = [];
  if (view === 'front') {
    // De face : chaque côté séparément (curl alterné, un bras qui triche…).
    let error: unknown = null;
    for (const side of ['left', 'right'] as Side[]) {
      try {
        results.push(analyzeSide(input, def, heightCm, side, view));
      } catch (e) {
        error = e;
      }
    }
    if (!results.length) throw error;
  } else {
    try {
      results = [analyzeSide(input, def, heightCm, nearSide(input.frames), view)];
    } catch {
      results = [analyzeSide(input, def, heightCm, 'avg', view)];
    }
  }
  // Côté principal : le plus de répétitions, puis la plus grande amplitude.
  results.sort((a, b) => b.reps.length - a.reps.length || b.amplitude - a.amplitude);
  const main = results[0];
  const t = input.frames.map((f) => f.t);

  // Fusion : une répétition faite des deux côtés en même temps ne compte qu'une fois (on garde le côté le moins bon).
  let reps = [...main.reps];
  for (const other of results.slice(1)) {
    for (const o of other.reps) {
      const k = reps.findIndex((r) => Math.abs(t[r.peak] - t[o.peak]) < 600);
      if (k < 0) reps.push(o);
      else if (o.score < reps[k].score) reps[k] = o;
    }
  }
  reps = reps.sort((a, b) => a.start - b.start).map((r, i) => ({ ...r, index: i }));
  if (view === 'front' && def.limb) {
    for (const r of reps) {
      if (r.side && r.cue.status !== 'ok') {
        const name = def.limb === 'bras' ? (r.side === 'left' ? 'Bras gauche' : 'Bras droit') : r.side === 'left' ? 'Jambe gauche' : 'Jambe droite';
        r.cue = { ...r.cue, text: `${name} : ${r.cue.text.charAt(0).toLowerCase()}${r.cue.text.slice(1)}` };
      }
    }
  }
  // Perte de vitesse par rapport à la 1re répétition du même côté.
  const firstBySide = new Map<string, number>();
  for (const r of reps) {
    const key = r.side ?? '-';
    const first = firstBySide.get(key);
    if (first === undefined) {
      if (r.peakSpeed > 0) firstBySide.set(key, r.peakSpeed);
    } else {
      r.speedLoss = Math.round(((r.peakSpeed - first) / first) * 100);
    }
  }

  const bySide = (side: Side | null) => results.find((x) => x.side === side) ?? main;
  const frames: FrameData[] = input.frames.map((f, i) => {
    const rep = reps.find((r) => i >= r.start && i <= r.end) ?? null;
    const phase = rep ? rep.phases.find((p) => i >= p.start && i <= p.end) ?? null : null;
    const src = rep ? bySide(rep.side) : main;
    return {
      t: f.t,
      uri: f.uri,
      detected: !!src.raw[i],
      sk: src.sk[i],
      points: f.points,
      signal: src.signal[i],
      speed: src.speed[i],
      rep: rep ? rep.index : null,
      phase,
    };
  });

  return {
    exercise,
    view,
    side: main.side,
    width: input.width,
    height: input.height,
    facing: main.facing,
    pxPerM: main.pxPerM,
    midfootX: main.midfootX,
    frames,
    reps,
    averageScore: reps.length ? Math.round(reps.reduce((sum, r) => sum + r.score, 0) / reps.length) : 0,
  };
}

/** Valeurs « en direct » d'une image (numérotées quand elles sont reliées à une articulation). */
export function liveValues(a: Analysis, frameIndex: number, refIndex: number): { n: number | null; label: string; joint?: Joint; value: string }[] {
  const def = EXERCISES[a.exercise];
  const cm = (px: number) => (px / a.pxPerM) * 100;
  const ctx: LiveCtx = { facing: a.facing, midfootX: a.midfootX, cm, ref: a.frames[refIndex].sk };
  const s = a.frames[frameIndex].sk;
  let n = 0;
  return def.live.filter((l) => (l.view ?? 'both') === 'both' || l.view === a.view).map((l) => ({ n: l.joint ? ++n : null, label: l.label, joint: l.joint, value: l.value(s, ctx) }));
}

export function statusColor(s: Status | 'wait'): string {
  return s === 'ok' ? '#a3e635' : s === 'warn' ? '#f59e0b' : s === 'bad' ? '#f43f5e' : '#64748b';
}

/** Exercice analysable correspondant à un exercice du catalogue (séance guidée), sinon null. */
export function formExerciseFor(name: string): ExerciseId | null {
  const n = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  // Pas de modèle d'analyse pour ces variantes de pompes, squat et soulevé de terre.
  if (/handstand|en equilibre|pistol|squat une jambe|high pull/.test(n)) return null;
  if (/overhead squat/.test(n)) return 'squat';
  if (/developpe (militaire|epaules)|overhead|push press|\bohp\b/.test(n)) return 'press';
  if (/developpe couche|bench/.test(n)) return 'bench';
  if (/traction|pull.?up|chin.?up/.test(n)) return 'pullup';
  if (/hip.?thrust|pont fessier|glute bridge/.test(n)) return 'hipthrust';
  if (/\bcurl\b/.test(n) && !/leg curl|ischio|poignet/.test(n)) return 'curl';
  if (/souleve de terre|deadlift|\brdl\b/.test(n)) return 'deadlift';
  if (/pompes?|push.?up/.test(n)) return 'pushup';
  if (/squat|thruster/.test(n) && !/bulgare|hack/.test(n)) return 'squat';
  return null;
}
