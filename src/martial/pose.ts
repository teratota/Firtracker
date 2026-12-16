/**
 * Personnage en 3D, tourné vers la cible (axe x), pour animer les techniques.
 * Une pose = angles des membres ; les positions 3D sont calculées (cinématique directe) et les pieds
 * posés au sol automatiquement. Module pur (aucune dépendance React Native) : testé par scripts/test-martial.ts.
 *
 * Repère : x vers la cible, y vers le bas (sol à y = 0), z sur le côté (côté avant du corps en z > 0).
 * Angles en degrés, absolus, mesurés depuis la verticale vers le bas : 0 = membre pendant,
 * 90 = horizontal vers l'avant, 180 = vers le haut, -90 = vers l'arrière.
 * On peut dépasser ±180 pour que l'interpolation passe par le bon côté.
 * Le 3e angle (facultatif) fait pivoter le membre autour de la verticale : + = vers l'extérieur de son
 * côté (genou de mawashi-geri armé sur le côté), - = vers l'intérieur (bras qui croise devant le corps).
 * Un 4e angle (facultatif) donne un pivot différent au segment bas (crochet : coude sur le côté, poing vers le centre).
 */

/** [segment haut (bras / cuisse), segment bas (avant-bras / tibia), pivot latéral, pivot du segment bas]. */
export type Limb = [number, number] | [number, number, number] | [number, number, number, number];
export type Hand = 'fist' | 'open';

export interface Pose {
  /** Déplacement horizontal du bassin (pas en avant > 0). */
  x?: number;
  /** Inclinaison du buste (+ = penché vers l'avant). */
  torso?: number;
  /** Inclinaison du buste sur le côté (+ = vers le côté avant), pour les esquives. */
  lean?: number;
  /** Rotation des épaules et des hanches autour de la verticale : 0 = de profil (hanmi), 1 = de face (shomen), 2 = de profil inversé. */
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

export type Pt = { x: number; y: number; z: number };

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

/** Direction d'un segment : angle dans le plan avant/arrière, puis pivot latéral du côté `side` (+1 avant, -1 arrière). */
function dir(deg: number, yaw: number, side: number) {
  const a = rad(deg);
  const y = rad(yaw) * side;
  return { x: Math.sin(a) * Math.cos(y), y: Math.cos(a), z: Math.sin(a) * Math.sin(y) };
}
const seg = (from: Pt, len: number, deg: number, yaw: number, side: number): Pt => {
  const d = dir(deg, yaw, side);
  return { x: from.x + len * d.x, y: from.y + len * d.y, z: from.z + len * d.z };
};

/** Largeurs : demi-écart des épaules et des hanches, écart des appuis. */
export const WIDTH = { shoulder: 8, hip: 4.5, stance: 3 };

/** Positions 3D des articulations. Le sol est à y = 0 (y vers le bas, donc le corps est en y < 0). */
export function skeleton(p: Pose): Skeleton {
  const tw = p.tw ?? 0;
  const torso = p.torso ?? 0;
  const th = rad(tw * 90);
  const thHip = rad(tw * 70);
  const legEnd = (l: Limb) => {
    const k = dir(l[0], l[2] ?? 0, 1);
    const f = dir(l[1], l[3] ?? l[2] ?? 0, 1);
    return BONES.thigh * k.y + BONES.shin * f.y;
  };
  // Pieds au sol : on calcule avec un bassin en y = 0, puis on remonte le tout.
  const y0 = -Math.max(legEnd(p.ll), legEnd(p.rl)) - (p.lift ?? 0);
  const hip: Pt = { x: p.x ?? 0, y: y0, z: 0 };
  const hw = WIDTH.hip;
  const hipL = { x: hip.x + hw * Math.cos(thHip), y: hip.y, z: hip.z + hw * Math.sin(thHip) + WIDTH.stance };
  const hipR = { x: hip.x - hw * Math.cos(thHip), y: hip.y, z: hip.z - hw * Math.sin(thHip) - WIDTH.stance };
  const lean = rad(p.lean ?? 0);
  const up = { x: Math.sin(rad(torso)) * Math.cos(lean), y: -Math.cos(rad(torso)) * Math.cos(lean), z: Math.sin(lean) };
  const neck: Pt = { x: hip.x + BONES.torso * up.x, y: hip.y + BONES.torso * up.y, z: BONES.torso * up.z };
  const head: Pt = { x: neck.x + BONES.neck * up.x, y: neck.y + BONES.neck * up.y, z: neck.z + BONES.neck * up.z };
  const sw = WIDTH.shoulder;
  const shL = { x: neck.x + sw * Math.cos(th), y: neck.y + 2, z: neck.z + sw * Math.sin(th) };
  const shR = { x: neck.x - sw * Math.cos(th), y: neck.y + 2, z: neck.z - sw * Math.sin(th) };
  const yaw = (l: Limb) => l[2] ?? 0;
  const yaw2 = (l: Limb) => l[3] ?? l[2] ?? 0;
  const elbowL = seg(shL, BONES.upper, p.la[0], yaw(p.la), 1);
  const elbowR = seg(shR, BONES.upper, p.ra[0], yaw(p.ra), -1);
  const kneeL = seg(hipL, BONES.thigh, p.ll[0], yaw(p.ll), 1);
  const kneeR = seg(hipR, BONES.thigh, p.rl[0], yaw(p.rl), -1);
  return {
    head,
    neck,
    hipL,
    hipR,
    shL,
    shR,
    elbowL,
    handL: seg(elbowL, BONES.fore, p.la[1], yaw2(p.la), 1),
    elbowR,
    handR: seg(elbowR, BONES.fore, p.ra[1], yaw2(p.ra), -1),
    kneeL,
    footL: seg(kneeL, BONES.shin, p.ll[1], yaw2(p.ll), 1),
    kneeR,
    footR: seg(kneeR, BONES.shin, p.rl[1], yaw2(p.rl), -1),
    lh: p.lh ?? 'fist',
    rh: p.rh ?? 'fist',
  };
}

export function hitPoint(s: Skeleton, h: HitPoint): Pt {
  return { lh: s.handL, rh: s.handR, le: s.elbowL, re: s.elbowR, lf: s.footL, rf: s.footR, lk: s.kneeL, rk: s.kneeR }[h];
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpLimb = (a: Limb, b: Limb, t: number): Limb => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2] ?? 0, b[2] ?? 0, t),
  lerp(a[3] ?? a[2] ?? 0, b[3] ?? b[2] ?? 0, t),
];

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    x: lerp(a.x ?? 0, b.x ?? 0, t),
    torso: lerp(a.torso ?? 0, b.torso ?? 0, t),
    tw: lerp(a.tw ?? 0, b.tw ?? 0, t),
    lean: lerp(a.lean ?? 0, b.lean ?? 0, t),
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

/** Boîte englobant toutes les poses d'une animation (pour cadrer la caméra). */
export function bounds(frames: Keyframe[]): { min: Pt; max: Pt } {
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  const total = cycleMs(frames);
  for (let ms = 0; ms < total; ms += 40) {
    const s = skeleton(frameAt(frames, ms).pose);
    for (const p of Object.values(s)) {
      if (typeof p !== 'object') continue;
      for (const k of ['x', 'y', 'z'] as const) {
        min[k] = Math.min(min[k], p[k]);
        max[k] = Math.max(max[k], p[k]);
      }
    }
  }
  min.y -= BONES.head;
  return { min, max: { ...max, y: Math.max(max.y, 0) } };
}

/* --------------------------------- Caméra --------------------------------- */

export interface Camera {
  /** Rotation autour du personnage (°) : 0 = de profil, 90 = de face. */
  yaw: number;
  /** Hauteur de vue (°) : 0 = à hauteur, + = vue plongeante. */
  pitch: number;
}

export interface Projected {
  x: number;
  y: number;
  /** Profondeur (plus grand = plus loin). */
  depth: number;
  /** Échelle de perspective à cette profondeur. */
  k: number;
}

/**
 * Projette un point 3D à l'écran (perspective), la caméra tournant autour de `center`.
 * yaw = 0 : profil, la cible à droite et le côté avant vers la caméra.
 */
export function project(p: Pt, cam: Camera, center: Pt, dist = 260): Projected {
  const x = p.x - center.x;
  const y = p.y - center.y;
  const z = p.z - center.z;
  const a = rad(cam.yaw);
  // Rotation autour de la verticale, puis inclinaison.
  const x1 = x * Math.cos(a) - z * Math.sin(a);
  const z1 = x * Math.sin(a) + z * Math.cos(a);
  const b = rad(cam.pitch);
  const y2 = y * Math.cos(b) - z1 * Math.sin(b);
  const z2 = y * Math.sin(b) + z1 * Math.cos(b);
  // z2 > 0 : vers la caméra.
  const depth = dist - z2;
  const k = dist / depth;
  return { x: x1 * k, y: y2 * k, depth, k };
}
