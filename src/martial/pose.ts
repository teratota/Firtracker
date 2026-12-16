/**
 * Bonhomme en fil de fer vu de profil (tourné vers la droite) pour animer les techniques.
 * Une pose = angles des membres ; les positions sont calculées (cinématique directe) et les pieds
 * posés au sol automatiquement. Module pur (aucune dépendance React Native) : testé par scripts/test-martial.ts.
 *
 * Angles en degrés, absolus, mesurés depuis la verticale vers le bas : 0 = membre pendant,
 * 90 = horizontal vers l'avant (vers la cible, à droite), 180 = vers le haut, -90 = vers l'arrière.
 * On peut dépasser ±180 pour que l'interpolation passe par le bon côté.
 */

/** [segment haut (bras / cuisse), segment bas (avant-bras / tibia)]. */
export type Limb = [number, number];
export type Hand = 'fist' | 'open';

export interface Pose {
  /** Déplacement horizontal du bassin (pas en avant > 0). */
  x?: number;
  /** Inclinaison du buste (+ = penché vers l'avant). */
  torso?: number;
  /** Rotation des épaules et des hanches : 0 = de profil (hanmi), 1 = de face (shomen), > 1 = épaule arrière passée devant. */
  tw?: number;
  /** Bras avant, bras arrière, jambe avant, jambe arrière (avant = côté gauche pour un droitier). */
  la: Limb;
  ra: Limb;
  ll: Limb;
  rl: Limb;
  lh?: Hand;
  rh?: Hand;
  /** Hauteur de saut (le pied le plus bas décolle du sol). */
  lift?: number;
}

/** Point du corps qui frappe (impact affiché) : main, coude, pied, genou, côté avant ou arrière. */
export type HitPoint = 'lh' | 'rh' | 'le' | 're' | 'lf' | 'rf' | 'lk' | 'rk';

export interface Keyframe {
  pose: Pose;
  /** Phase affichée : « Garde », « Armé », « Frappe », « Retour »… */
  label: string;
  /** Temps pour atteindre cette pose depuis la précédente (ms, vitesse normale). */
  ms: number;
  /** Temps d'arrêt sur la pose (ms). */
  hold?: number;
  /** Impact à cet endroit quand la pose est atteinte. */
  hit?: HitPoint;
}

export type Pt = { x: number; y: number };

export interface Skeleton {
  head: Pt;
  neck: Pt;
  hipL: Pt;
  hipR: Pt;
  shL: Pt;
  shR: Pt;
  elbowL: Pt;
  handL: Pt;
  elbowR: Pt;
  handR: Pt;
  kneeL: Pt;
  footL: Pt;
  kneeR: Pt;
  footR: Pt;
  lh: Hand;
  rh: Hand;
}

export const BONES = { torso: 36, neck: 11, head: 8, upper: 20, fore: 19, thigh: 27, shin: 27 };

const rad = (d: number) => (d * Math.PI) / 180;
const seg = (from: Pt, len: number, deg: number): Pt => ({ x: from.x + len * Math.sin(rad(deg)), y: from.y + len * Math.cos(rad(deg)) });

/** Positions des articulations. Le sol est à y = 0 (y vers le bas, donc le corps est en y < 0). */
export function skeleton(p: Pose): Skeleton {
  const tw = p.tw ?? 0;
  const torso = p.torso ?? 0;
  // Pieds au sol : on calcule d'abord avec un bassin en (x, 0), puis on remonte le tout.
  const legDrop = (l: Limb) => BONES.thigh * Math.cos(rad(l[0])) + BONES.shin * Math.cos(rad(l[1]));
  const hipOffL = 3.5 * (1 - tw);
  const y0 = -Math.max(legDrop(p.ll), legDrop(p.rl)) - (p.lift ?? 0);
  const hip: Pt = { x: p.x ?? 0, y: y0 };
  const hipL = { x: hip.x + hipOffL, y: hip.y };
  const hipR = { x: hip.x - hipOffL, y: hip.y };
  const neck: Pt = { x: hip.x + BONES.torso * Math.sin(rad(torso)), y: hip.y - BONES.torso * Math.cos(rad(torso)) };
  const head: Pt = { x: neck.x + BONES.neck * Math.sin(rad(torso)), y: neck.y - BONES.neck * Math.cos(rad(torso)) };
  const shOff = 7 * (1 - tw);
  const shL = { x: neck.x + shOff, y: neck.y + 2 };
  const shR = { x: neck.x - shOff, y: neck.y + 2 };
  const elbowL = seg(shL, BONES.upper, p.la[0]);
  const elbowR = seg(shR, BONES.upper, p.ra[0]);
  const kneeL = seg(hipL, BONES.thigh, p.ll[0]);
  const kneeR = seg(hipR, BONES.thigh, p.rl[0]);
  return {
    head,
    neck,
    hipL,
    hipR,
    shL,
    shR,
    elbowL,
    handL: seg(elbowL, BONES.fore, p.la[1]),
    elbowR,
    handR: seg(elbowR, BONES.fore, p.ra[1]),
    kneeL,
    footL: seg(kneeL, BONES.shin, p.ll[1]),
    kneeR,
    footR: seg(kneeR, BONES.shin, p.rl[1]),
    lh: p.lh ?? 'fist',
    rh: p.rh ?? 'fist',
  };
}

export function hitPoint(s: Skeleton, h: HitPoint): Pt {
  return { lh: s.handL, rh: s.handR, le: s.elbowL, re: s.elbowR, lf: s.footL, rf: s.footR, lk: s.kneeL, rk: s.kneeR }[h];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpLimb = (a: Limb, b: Limb, t: number): Limb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    x: lerp(a.x ?? 0, b.x ?? 0, t),
    torso: lerp(a.torso ?? 0, b.torso ?? 0, t),
    tw: lerp(a.tw ?? 0, b.tw ?? 0, t),
    lift: lerp(a.lift ?? 0, b.lift ?? 0, t),
    la: lerpLimb(a.la, b.la, t),
    ra: lerpLimb(a.ra, b.ra, t),
    ll: lerpLimb(a.ll, b.ll, t),
    rl: lerpLimb(a.rl, b.rl, t),
    lh: t < 0.5 ? a.lh : b.lh,
    rh: t < 0.5 ? a.rh : b.rh,
  };
}

/** Durée d'un cycle complet (retour à la première pose compris), en ms à vitesse normale. */
export function cycleMs(frames: Keyframe[]): number {
  return frames.reduce((t, f) => t + f.ms + (f.hold ?? 0), 0);
}

export interface Frame {
  pose: Pose;
  /** Phase en cours (dernière pose atteinte ou visée). */
  index: number;
  label: string;
  /** Impact en cours et son âge (0 → 1), pour l'afficher en fondu. */
  hit?: { at: HitPoint; age: number };
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Pose à l'instant `ms` d'une animation en boucle. La première image sert de point de départ :
 * son `ms` est le temps de retour depuis la dernière pose.
 */
export function frameAt(frames: Keyframe[], ms: number): Frame {
  const total = cycleMs(frames);
  let t = ((ms % total) + total) % total;
  for (let k = 0; k < frames.length; k++) {
    const i = (k + 1) % frames.length;
    const f = frames[i];
    const prev = frames[k];
    if (t < f.ms) {
      // Les frappes partent vite et freinent à l'impact, le reste est fluide.
      const u = f.hit ? easeOut(t / f.ms) : easeInOut(t / f.ms);
      return { pose: lerpPose(prev.pose, f.pose, u), index: i, label: f.label };
    }
    t -= f.ms;
    const hold = f.hold ?? 0;
    if (t < hold) return { pose: f.pose, index: i, label: f.label, hit: f.hit ? { at: f.hit, age: t / hold } : undefined };
    t -= hold;
  }
  return { pose: frames[0].pose, index: 0, label: frames[0].label };
}

/** Instant (ms) où la phase `index` est atteinte, pour afficher une phase précise (pas à pas). */
export function phaseStart(frames: Keyframe[], index: number): number {
  let t = 0;
  for (let k = 0; k < frames.length; k++) {
    const i = (k + 1) % frames.length;
    t += frames[i].ms;
    // Juste après l'arrivée (pendant l'arrêt), ou juste avant si la phase n'a pas d'arrêt.
    if (i === index) return (frames[i].hold ?? 0) > 0 ? t + 1 : t - 1;
    t += frames[i].hold ?? 0;
  }
  return 0;
}

/** Cadre englobant toutes les poses d'une animation (pour le viewBox du dessin). */
export function bounds(frames: Keyframe[], pad = 10): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  const total = cycleMs(frames);
  for (let ms = 0; ms < total; ms += 40) {
    const s = skeleton(frameAt(frames, ms).pose);
    for (const p of Object.values(s)) {
      if (typeof p !== 'object') continue;
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
    }
  }
  y0 -= BONES.head;
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: -y0 + pad + 4 };
}
