/**
 * Contrôle de la garde au sac de frappe, à partir des poses de la caméra (33 points ML Kit,
 * [x, y, z, visibilité] par point, en pixels de l'image).
 * - garde basse : une main reste nettement sous les épaules plus de `lowMs` hors d'un coup ;
 * - coups : pics de vitesse d'un poignet (rapportée à la taille du buste), estimation seulement.
 * Module pur : testé par scripts/test-boxing.ts.
 */

const NOSE = 0;
const L_SH = 11;
const R_SH = 12;
const L_WR = 15;
const R_WR = 16;
const L_HIP = 23;
const R_HIP = 24;

interface Pt {
  x: number;
  y: number;
  v: number;
}

const at = (p: number[], i: number): Pt => ({ x: p[i * 4], y: p[i * 4 + 1], v: p[i * 4 + 3] ?? 0 });
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export interface GuardOptions {
  /** Main sous l'épaule de plus de `lowRatio` × échelle du buste = main basse. */
  lowRatio: number;
  /** Durée minimale d'une garde basse avant de la signaler (ms). */
  lowMs: number;
  /** Écart minimal entre deux rappels « garde haute » (ms). */
  remindMs: number;
  /** Vitesse du poignet (échelles par seconde) au-delà de laquelle on compte un coup. */
  hitSpeed: number;
  /** Temps mort après un coup, par main (ms). */
  hitGapMs: number;
}

export const GUARD_DEFAULTS: GuardOptions = { lowRatio: 0.45, lowMs: 1500, remindMs: 8000, hitSpeed: 5.5, hitGapMs: 280 };

export interface GuardEvent {
  /** Rappel à dire (« Garde haute ! ») ou null. */
  remind: 'left' | 'right' | 'both' | null;
  /** Coups détectés sur cette image. */
  hits: number;
}

/** Taille de référence du corps : largeur d'épaules (de face) ou buste (de profil), en pixels. */
export function bodyScale(p: number[]): number | null {
  const ls = at(p, L_SH);
  const rs = at(p, R_SH);
  if (ls.v < 0.5 && rs.v < 0.5) return null;
  const sw = ls.v >= 0.5 && rs.v >= 0.5 ? dist(ls, rs) : 0;
  const lh = at(p, L_HIP);
  const rh = at(p, R_HIP);
  let torso = 0;
  if (ls.v >= 0.5 && lh.v >= 0.5) torso = Math.max(torso, dist(ls, lh));
  if (rs.v >= 0.5 && rh.v >= 0.5) torso = Math.max(torso, dist(rs, rh));
  // Sans les hanches (cadrage serré) : distance nez-épaule comme repère grossier.
  const nose = at(p, NOSE);
  const neck = nose.v >= 0.5 ? Math.max(ls.v >= 0.5 ? dist(nose, ls) : 0, rs.v >= 0.5 ? dist(nose, rs) : 0) * 1.6 : 0;
  const s = Math.max(sw, torso * 0.75, neck);
  return s > 1 ? s : null;
}

export class GuardTracker {
  opts: GuardOptions;
  /** Images où la garde a pu être évaluée, et celles où elle était haute. */
  frames = 0;
  upFrames = 0;
  hits = 0;
  reminders = 0;
  /** Mains basses sur la dernière image (pour colorer le squelette). */
  lowNow = { left: false, right: false };
  private lowSince: { left: number | null; right: number | null } = { left: null, right: null };
  private lastRemind = -Infinity;
  private prev: { t: number; l: Pt; r: Pt; scale: number } | null = null;
  private lastHit = { left: -Infinity, right: -Infinity };
  private speed = { left: 0, right: 0 };
  /** Dernier coup d'une main : on ne surveille pas la garde de cette main juste après. */
  private active = { left: -Infinity, right: -Infinity };

  constructor(opts: Partial<GuardOptions> = {}) {
    this.opts = { ...GUARD_DEFAULTS, ...opts };
  }

  /** Part du temps passé garde haute (0–100), null si rien d'exploitable. */
  get guardPct(): number | null {
    return this.frames >= 10 ? Math.round((100 * this.upFrames) / this.frames) : null;
  }

  /** Oublie l'élan en cours (reprise après une pause ou un repos). */
  resetMotion() {
    this.prev = null;
    this.lowSince = { left: null, right: null };
    this.speed = { left: 0, right: 0 };
  }

  push(t: number, points: number[]): GuardEvent {
    const none: GuardEvent = { remind: null, hits: 0 };
    if (!points || points.length < 33 * 4) {
      this.prev = null;
      return none;
    }
    const scale = bodyScale(points);
    if (!scale) {
      this.prev = null;
      return none;
    }
    const ls = at(points, L_SH);
    const rs = at(points, R_SH);
    const lw = at(points, L_WR);
    const rw = at(points, R_WR);
    const shY = ls.v >= 0.5 && rs.v >= 0.5 ? (ls.y + rs.y) / 2 : ls.v >= 0.5 ? ls.y : rs.y;

    // Coups : pic de vitesse d'un poignet.
    let hits = 0;
    if (this.prev && t > this.prev.t) {
      const dt = (t - this.prev.t) / 1000;
      if (dt < 0.25) {
        const k = 1 / ((scale + this.prev.scale) / 2) / dt;
        const sl = lw.v >= 0.4 && this.prev.l.v >= 0.4 ? dist(lw, this.prev.l) * k : 0;
        const sr = rw.v >= 0.4 && this.prev.r.v >= 0.4 ? dist(rw, this.prev.r) * k : 0;
        for (const [side, s] of [['left', sl], ['right', sr]] as const) {
          // Un coup = la vitesse dépasse le seuil en montant, et la main n'a pas frappé à l'instant.
          if (s >= this.opts.hitSpeed && this.speed[side] < this.opts.hitSpeed && t - this.lastHit[side] >= this.opts.hitGapMs) {
            this.lastHit[side] = t;
            hits++;
          }
          if (s >= this.opts.hitSpeed * 0.6) this.active[side] = t;
          this.speed[side] = s;
        }
      }
    }
    this.prev = { t, l: lw, r: rw, scale };
    this.hits += hits;

    // Garde : chaque main visible doit rester près du visage (au-dessus de la ligne d'épaules + marge).
    const low = (w: Pt) => w.v >= 0.5 && w.y - shY > this.opts.lowRatio * scale;
    const seen = (lw.v >= 0.5 ? 1 : 0) + (rw.v >= 0.5 ? 1 : 0);
    if (!seen) {
      this.lowNow = { left: false, right: false };
      return { remind: null, hits };
    }
    // Pendant un coup et juste après (uppercut, coup au corps), la main peut descendre.
    const busyL = t - this.active.left < 600;
    const busyR = t - this.active.right < 600;
    const lowL = low(lw) && !busyL;
    const lowR = low(rw) && !busyR;
    this.lowNow = { left: lowL, right: lowR };
    this.frames++;
    if (!lowL && !lowR) this.upFrames++;
    this.lowSince.left = lowL ? (this.lowSince.left ?? t) : null;
    this.lowSince.right = lowR ? (this.lowSince.right ?? t) : null;
    const longL = this.lowSince.left !== null && t - this.lowSince.left >= this.opts.lowMs;
    const longR = this.lowSince.right !== null && t - this.lowSince.right >= this.opts.lowMs;
    let remind: GuardEvent['remind'] = null;
    if ((longL || longR) && t - this.lastRemind >= this.opts.remindMs) {
      remind = longL && longR ? 'both' : longL ? 'left' : 'right';
      this.lastRemind = t;
      this.reminders++;
    }
    return { remind, hits };
  }
}

/** Phrase de rappel (la caméra frontale est en miroir : on ne nomme pas la main, on dit « avant/arrière » seulement si sûr). */
export function guardSpeech(r: 'left' | 'right' | 'both'): string {
  return r === 'both' ? 'Garde haute ! Les deux mains au visage.' : 'Garde haute ! Remonte la main.';
}
