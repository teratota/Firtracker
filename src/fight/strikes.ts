/**
 * Combat réel : reconnaissance des coups et des défenses à partir du squelette ML Kit en direct
 * (33 points × [x, y, z, probabilité], repère de l'image, caméra frontale en miroir).
 *
 * Tout est ramené à la largeur d'épaules (s) pour ne pas dépendre de la distance au téléphone.
 * Un coup = un mouvement rapide du poignet, analysé quand il se termine :
 *  - vers la caméra (z qui diminue) → coup droit : jab (bras avant) ou direct (bras arrière) ;
 *  - surtout vers le haut, en finissant à hauteur du menton → uppercut ;
 *  - surtout en travers, vers l'axe du corps, bras plié → crochet.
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

/** Réglages (exposés pour les ajuster sur l'appareil pendant le prototype). */
export const TUNING = {
  /** Visibilité minimale d'un point. */
  minVis: 0.5,
  /** Poids de la profondeur ML Kit (plus bruitée que x et y). */
  zWeight: 0.6,
  /** Vitesse du poignet pour démarrer / terminer un coup (largeurs d'épaules par seconde). */
  vStart: 3.2,
  vEnd: 1.4,
  /** Durée max d'un coup avant analyse forcée (ms). */
  maxMs: 450,
  /** Déplacement minimal du poignet pendant le coup (largeurs d'épaules). */
  minTravel: 0.45,
  /** Délai minimal entre deux coups du même bras (ms). */
  refractoryMs: 220,
  /** Esquive : décalage du nez par rapport aux hanches (largeurs d'épaules). */
  dodgeX: 0.45,
  /** Baissé : descente du nez par rapport à la hauteur de référence (largeurs d'épaules). */
  duckY: 0.45,
  /** Garde haute : poignet à moins de cette distance du nez (largeurs d'épaules). */
  guardDist: 0.95,
};

interface ArmTrack {
  prev: { x: number; y: number; z: number; t: number } | null;
  moving: boolean;
  start: { x: number; y: number; z: number; t: number } | null;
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
      // Position du poignet normalisée, relative à l'épaule du même côté.
      const cur = { x: (wr.x - sh.x) / s, y: (wr.y - sh.y) / s, z: ((wr.z - sh.z) / s) * TUNING.zWeight, t };
      const tr = this.tracks[arm];
      const prev = tr.prev;
      tr.prev = cur;
      if (!prev || t <= prev.t) continue;
      const dt = (t - prev.t) / 1000;
      if (dt > 0.25) {
        tr.moving = false;
        continue;
      }
      const speed = Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z) / dt;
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
      const kind = classify(tr.start!, cur, inward, arm === this.leadArm(), reach);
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

/** Nature du coup d'après le déplacement du poignet (repère normalisé, relatif à l'épaule). */
export function classify(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  inward: { x: number; y: number },
  lead: boolean,
  reach: number
): StrikeKind | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const travel = Math.hypot(dx, dy, dz);
  if (travel < TUNING.minTravel) return null;
  const toward = -dz; // vers la caméra
  const up = -dy;
  const across = dx * inward.x + dy * inward.y; // vers l'axe du corps
  const endHigh = b.y < 0.35; // poignet à hauteur d'épaule ou au-dessus (y vers le bas)
  if (toward >= 0.6 * travel || (toward >= 0.4 * travel && reach >= 1.1 && Math.abs(across) < toward)) {
    return lead ? 'jab' : 'direct';
  }
  if (up >= 0.55 * travel && endHigh) return lead ? 'uppercut-avant' : 'uppercut-arriere';
  if (across >= 0.55 * travel && endHigh) return lead ? 'crochet-avant' : 'crochet-arriere';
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
