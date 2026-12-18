/**
 * Combat réel : reconnaissance des coups et des défenses à partir du squelette ML Kit en direct
 * (33 points × [x, y, z, probabilité], repère de l'image, caméra frontale en miroir).
 *
 * Tout est ramené à la largeur d'épaules (s) pour ne pas dépendre de la distance au téléphone.
 * Un coup = un mouvement rapide du poignet OU du coude, analysé quand il se termine. Face à la
 * caméra, un coup droit bouge peu le poignet à l'image (il part vers l'objectif) : c'est surtout le
 * coude qui monte et s'écarte, d'où le suivi des deux.
 *  - surtout en travers, vers l'axe du corps, à hauteur de tête → crochet ;
 *  - surtout vers le haut, en partant du bas → uppercut ;
 *  - sinon, bras qui s'allonge (profondeur, coude qui monte, allonge qui augmente) → coup droit :
 *    jab (bras avant) ou direct (bras arrière).
 * Un bras qui revient en garde (allonge qui diminue, mouvement vers le bas) n'est pas un coup.
 * Logique pure (sans React ni three.js), testée dans scripts/test-fight.ts.
 */

export type Stance = 'droitier' | 'gaucher';
export type Arm = 'L' | 'R';
export type StrikeKind = 'jab' | 'direct' | 'crochet-avant' | 'crochet-arriere' | 'uppercut-avant' | 'uppercut-arriere';
export type DefenseState = 'garde' | 'garde-basse' | 'esquive-gauche' | 'esquive-droite' | 'baisse' | 'absent';

export const STRIKE_LABELS: Record<StrikeKind, string> = {
  jab: 'Jab',
  direct: 'Direct',
  'crochet-avant': 'Crochet avant',
  'crochet-arriere': 'Crochet arrière',
  'uppercut-avant': 'Uppercut avant',
  'uppercut-arriere': 'Uppercut arrière',
};

export const DEFENSE_LABELS: Record<DefenseState, string> = {
  garde: 'Garde haute',
  'garde-basse': 'Garde basse',
  'esquive-gauche': 'Esquive gauche',
  'esquive-droite': 'Esquive droite',
  baisse: 'Baissé',
  absent: 'Personne',
};

export interface StrikeEvent {
  kind: StrikeKind;
  arm: Arm;
  /** Instant de fin du coup (repère des images, ms). */
  t: number;
  /** Vitesse de pointe du poignet (largeurs d'épaules par seconde). */
  speed: number;
  /** Allonge en fin de coup (distance épaule → poignet / largeur d'épaules). */
  reach: number;
}

/** Indices ML Kit. */
export const P = {
  nose: 0,
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lHip: 23,
  rHip: 24,
} as const;

export interface Vec {
  x: number;
  y: number;
  z: number;
  v: number;
}

export function pt(points: number[], i: number): Vec {
  return { x: points[i * 4], y: points[i * 4 + 1], z: points[i * 4 + 2], v: points[i * 4 + 3] ?? 1 };
}

export type Sensitivity = 'basse' | 'normale' | 'haute';

/** Seuils de mouvement selon la sensibilité choisie dans l'écran. */
export const SENSITIVITY: Record<Sensitivity, { vStart: number; vEnd: number; minTravel: number }> = {
  basse: { vStart: 3.0, vEnd: 1.3, minTravel: 0.45 },
  normale: { vStart: 2.2, vEnd: 1.0, minTravel: 0.32 },
  haute: { vStart: 1.6, vEnd: 0.8, minTravel: 0.22 },
};

/** Réglages (exposés pour les ajuster sur l'appareil pendant le prototype). */
export const TUNING = {
  /** Visibilité minimale d'un point. */
  minVis: 0.5,
  /** Poids de la profondeur ML Kit (plus bruitée que x et y). */
  zWeight: 0.6,
  /** Vitesse du poignet pour démarrer / terminer un coup (largeurs d'épaules par seconde). */
  vStart: SENSITIVITY.normale.vStart,
  vEnd: SENSITIVITY.normale.vEnd,
  /** Durée max d'un coup avant analyse forcée (ms). */
  maxMs: 500,
  /** Déplacement minimal (poignet + coude) pendant le coup (largeurs d'épaules). */
  minTravel: SENSITIVITY.normale.minTravel,
  /** Délai minimal entre deux coups du même bras (ms) : couvre le retour en garde. */
  refractoryMs: 300,
  /** Écart max entre deux images avant de perdre le fil (s) : tolère une détection lente. */
  maxGap: 0.4,
  /** Esquive : décalage du nez par rapport aux hanches (largeurs d'épaules). */
  dodgeX: 0.45,
  /** Baissé : descente du nez par rapport à la hauteur de référence (largeurs d'épaules). */
  duckY: 0.45,
  /** Garde haute : poignet à moins de cette distance du nez (largeurs d'épaules). */
  guardDist: 0.95,
};

/** Poignet (x, y, z) et coude (ex, ey), relatifs à l'épaule du même bras, normalisés. */
export interface ArmSample {
  x: number;
  y: number;
  z: number;
  ex: number;
  ey: number;
  reach: number;
  t: number;
}

interface ArmTrack {
  prev: ArmSample | null;
  moving: boolean;
  start: ArmSample | null;
  peak: number;
  lastStrike: number;
}

const newTrack = (): ArmTrack => ({ prev: null, moving: false, start: null, peak: 0, lastStrike: -1e9 });

export interface ArmState {
  /** Position du poignet par rapport au milieu des épaules (largeurs d'épaules ; x vers la droite de l'écran, y vers le bas). */
  x: number;
  y: number;
  /** Allonge 0 (bras replié) → 1 (bras tendu vers la caméra). */
  ext: number;
  /** Coude, même repère. */
  ex: number;
  ey: number;
  visible: boolean;
}

export interface FrameResult {
  strikes: StrikeEvent[];
  defense: DefenseState;
  arms: Record<Arm, ArmState>;
  /** Largeur d'épaules en pixels de l'image (0 si personne). */
  scale: number;
}

const HIDDEN: ArmState = { x: 0, y: 0, ext: 0, ex: 0, ey: 0, visible: false };

/**
 * Suit une personne image par image. `push` renvoie les coups terminés sur cette image, l'état de
 * défense et la position des bras (pour piloter les gants à l'écran).
 */
export class StrikeDetector {
  stance: Stance;
  private tracks: Record<Arm, ArmTrack> = { L: newTrack(), R: newTrack() };
  /** Hauteur de référence du nez (debout), relative aux hanches, apprise lentement. */
  private noseRef: number | null = null;

  constructor(stance: Stance = 'droitier') {
    this.stance = stance;
  }

  setSensitivity(level: Sensitivity) {
    Object.assign(TUNING, SENSITIVITY[level]);
  }

  reset() {
    this.tracks = { L: newTrack(), R: newTrack() };
    this.noseRef = null;
  }

  /** Bras avant : le gauche pour un droitier. */
  leadArm(): Arm {
    return this.stance === 'droitier' ? 'L' : 'R';
  }

  push(t: number, points: number[]): FrameResult {
    const empty: FrameResult = { strikes: [], defense: 'absent', arms: { L: HIDDEN, R: HIDDEN }, scale: 0 };
    if (!points || points.length < 33 * 4) {
      this.tracks.L.prev = this.tracks.R.prev = null;
      return empty;
    }
    const ls = pt(points, P.lShoulder);
    const rs = pt(points, P.rShoulder);
    if (ls.v < TUNING.minVis || rs.v < TUNING.minVis) return empty;
    const s = Math.hypot(ls.x - rs.x, ls.y - rs.y);
    if (s < 8) return empty;
    const cx = (ls.x + rs.x) / 2;
    const cy = (ls.y + rs.y) / 2;

    const strikes: StrikeEvent[] = [];
    const arms = { L: HIDDEN, R: HIDDEN } as Record<Arm, ArmState>;
    for (const arm of ['L', 'R'] as Arm[]) {
      const sh = arm === 'L' ? ls : rs;
      const other = arm === 'L' ? rs : ls;
      const el = pt(points, arm === 'L' ? P.lElbow : P.rElbow);
      const wr = pt(points, arm === 'L' ? P.lWrist : P.rWrist);
      const visible = wr.v >= TUNING.minVis;
      const reach = Math.hypot(wr.x - sh.x, wr.y - sh.y, (wr.z - sh.z) * TUNING.zWeight) / s;
      // Allonge « vers la caméra » : profondeur du poignet devant l'épaule.
      const fwd = Math.max(0, (sh.z - wr.z) / s);
      arms[arm] = {
        x: (wr.x - cx) / s,
        y: (wr.y - cy) / s,
        ext: clamp01((fwd - 0.2) / 1.1),
        ex: (el.x - cx) / s,
        ey: (el.y - cy) / s,
        visible,
      };
      if (!visible) {
        this.tracks[arm].prev = null;
        this.tracks[arm].moving = false;
        continue;
      }
      // Poignet et coude normalisés, relatifs à l'épaule du même côté.
      const elOk = el.v >= TUNING.minVis;
      const cur: ArmSample = {
        x: (wr.x - sh.x) / s,
        y: (wr.y - sh.y) / s,
        z: ((wr.z - sh.z) / s) * TUNING.zWeight,
        ex: elOk ? (el.x - sh.x) / s : NaN,
        ey: elOk ? (el.y - sh.y) / s : NaN,
        reach,
        t,
      };
      const tr = this.tracks[arm];
      const prev = tr.prev;
      tr.prev = cur;
      if (!prev || t <= prev.t) continue;
      const dt = (t - prev.t) / 1000;
      if (dt > TUNING.maxGap) {
        tr.moving = false;
        continue;
      }
      const wSpeed = Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z) / dt;
      const eSpeed = Number.isFinite(cur.ex) && Number.isFinite(prev.ex) ? Math.hypot(cur.ex - prev.ex, cur.ey - prev.ey) / dt : 0;
      const speed = Math.max(wSpeed, eSpeed);
      if (!tr.moving) {
        if (speed >= TUNING.vStart && t - tr.lastStrike >= TUNING.refractoryMs) {
          tr.moving = true;
          tr.start = prev;
          tr.peak = speed;
        }
        continue;
      }
      tr.peak = Math.max(tr.peak, speed);
      const ended = speed <= TUNING.vEnd || t - tr.start!.t >= TUNING.maxMs;
      if (!ended) continue;
      tr.moving = false;
      // Direction « vers l'axe du corps » pour ce bras : de cette épaule vers l'autre.
      const inward = { x: (other.x - sh.x) / s, y: (other.y - sh.y) / s };
      const kind = classify(tr.start!, cur, inward, arm === this.leadArm());
      if (kind) {
        tr.lastStrike = t;
        strikes.push({ kind, arm, t, speed: round2(tr.peak), reach: round2(reach) });
      }
    }

    return { strikes, defense: this.defense(points, s, cx, cy, arms), arms, scale: s };
  }

  private defense(points: number[], s: number, cx: number, cy: number, arms: Record<Arm, ArmState>): DefenseState {
    const nose = pt(points, P.nose);
    const lh = pt(points, P.lHip);
    const rh = pt(points, P.rHip);
    if (nose.v < TUNING.minVis) return 'absent';
    const hipsSeen = lh.v >= TUNING.minVis && rh.v >= TUNING.minVis;
    // Hauteur du nez par rapport aux hanches (ou aux épaules si les hanches sont hors champ).
    const baseX = hipsSeen ? (lh.x + rh.x) / 2 : cx;
    const baseY = hipsSeen ? (lh.y + rh.y) / 2 : cy;
    const height = (baseY - nose.y) / s;
    if (this.noseRef === null) this.noseRef = height;
    // Référence : monte vite (se redresser), descend très lentement (un retrait ne la fait pas baisser).
    else this.noseRef = height > this.noseRef ? this.noseRef + (height - this.noseRef) * 0.3 : this.noseRef + (height - this.noseRef) * 0.005;
    if (this.noseRef - height >= TUNING.duckY) return 'baisse';
    const dx = (nose.x - baseX) / s;
    // Image en miroir : un décalage vers la gauche de l'écran = esquive vers sa gauche.
    if (dx <= -TUNING.dodgeX) return 'esquive-gauche';
    if (dx >= TUNING.dodgeX) return 'esquive-droite';
    const nx = (nose.x - cx) / s;
    const ny = (nose.y - cy) / s;
    const near = (a: ArmState) => a.visible && Math.hypot(a.x - nx, a.y - ny) <= TUNING.guardDist;
    return near(arms.L) && near(arms.R) ? 'garde' : 'garde-basse';
  }
}

/** Nature du coup d'après le déplacement du poignet et du coude (repère normalisé, relatif à l'épaule). */
export function classify(a: ArmSample, b: ArmSample, inward: { x: number; y: number }, lead: boolean): StrikeKind | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const wTravel = Math.hypot(dx, dy, dz);
  const elbow = Number.isFinite(a.ex) && Number.isFinite(b.ex);
  const edx = elbow ? b.ex - a.ex : 0;
  const edy = elbow ? b.ey - a.ey : 0;
  const eTravel = Math.hypot(edx, edy);
  if (wTravel + 0.8 * eTravel < TUNING.minTravel) return null;
  const toward = -dz; // vers la caméra
  const up = -dy;
  const across = dx * inward.x + dy * inward.y; // vers l'axe du corps
  const elbowUp = -edy;
  const reachGain = b.reach - a.reach;
  const endHigh = b.y < 0.45; // poignet vers la hauteur des épaules ou au-dessus (y vers le bas)
  // Retour en garde : le bras se replie, ou la main redescend.
  // Retour en garde : le poignet s'éloigne de la caméra, ou se replie en même temps que le coude redescend.
  if (toward < -0.1 || (reachGain < -0.12 && elbowUp < -0.1 && up < 0.25)) return null;
  if (dy > 0.6 * wTravel && wTravel > 0.2) return null;
  if (across >= 0.5 * wTravel && across >= 0.25 && endHigh) return lead ? 'crochet-avant' : 'crochet-arriere';
  if (up >= 0.6 * wTravel && up >= 0.25 && a.y > 0.35 && endHigh) return lead ? 'uppercut-avant' : 'uppercut-arriere';
  if (endHigh && (toward >= 0.2 || elbowUp >= 0.15 || reachGain >= 0.1 || wTravel >= TUNING.minTravel)) return lead ? 'jab' : 'direct';
  return null;
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function round2(v: number) {
  return Math.round(v * 100) / 100;
}

/** Cadence moyenne (images par seconde) sur une fenêtre glissante d'instants en ms. */
export class RateMeter {
  private times: number[] = [];
  private windowMs: number;
  constructor(windowMs = 1000) {
    this.windowMs = windowMs;
  }
  tick(t: number) {
    this.times.push(t);
    while (this.times.length && t - this.times[0] > this.windowMs) this.times.shift();
  }
  rate(): number {
    const n = this.times.length;
    if (n < 2) return 0;
    const span = this.times[n - 1] - this.times[0];
    return span > 0 ? Math.round(((n - 1) * 1000) / span) : 0;
  }
}
