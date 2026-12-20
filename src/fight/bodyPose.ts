/**
 * Combat réel, vue à la troisième personne : transforme ton squelette (ML Kit, 33 points, image en
 * miroir) en directions de membres pour ton avatar 3D.
 *
 * Repère de l'avatar : il regarde vers +z (vers l'adversaire, donc vers le téléphone), sa gauche = +x,
 * le haut = +y. Ton bras gauche est à gauche de l'image (miroir), donc x local = -(x image).
 *
 * Profondeur : la valeur z de ML Kit est peu fiable. On estime l'avancée d'un segment par son
 * raccourcissement à l'image : un avant-bras de longueur L qui ne mesure plus que d à l'écran pointe
 * vers la caméra de √(L² − d²). Les longueurs (en largeurs d'épaules) sont apprises : la plus grande
 * longueur vue à l'écran, jamais sous une valeur par défaut. Le signe (vers l'avant ou l'arrière)
 * vient de z, avec un biais vers l'avant pour les bras (on frappe devant soi).
 */
import { pt } from './strikes';
import type { Arm, Vec } from './strikes';

export interface Dir {
  x: number;
  y: number;
  z: number;
}

export interface BodyPose {
  /** Directions unitaires épaule → coude (upper) et coude → poignet (fore). null = bras hors champ. */
  arms: Record<Arm, { upper: Dir; fore: Dir } | null>;
  /** Directions hanche → genou et genou → cheville. null = jambe hors champ. */
  legs: Record<Arm, { thigh: Dir; shin: Dir } | null>;
  /** Main : poignet → milieu index/auriculaire (orientation du gant). */
  hands: Record<Arm, Dir | null>;
  /** Pied : talon → pointe. */
  feet: Record<Arm, Dir | null>;
  /** Tête (yeux, oreilles, nez) : yaw > 0 = tournée vers sa droite, pitch > 0 = baissée, roll > 0 = penchée à droite. */
  head: { yaw: number; pitch: number; roll: number } | null;
  /** Rotation du buste autour de la verticale (rad, > 0 = épaule droite en avant). */
  yaw: number;
  /** Inclinaison latérale (rad, > 0 = penché vers sa droite). */
  roll: number;
  /** Décalage latéral (m, > 0 = vers sa gauche) et descente (m, > 0 = baissé). */
  shift: number;
  drop: number;
}

/** Indices ML Kit des membres. */
const J = {
  nose: 0,
  sh: { L: 11, R: 12 },
  el: { L: 13, R: 14 },
  wr: { L: 15, R: 16 },
  ear: { L: 7, R: 8 },
  pinky: { L: 17, R: 18 },
  index: { L: 19, R: 20 },
  hip: { L: 23, R: 24 },
  knee: { L: 25, R: 26 },
  ank: { L: 27, R: 28 },
  heel: { L: 29, R: 30 },
  toe: { L: 31, R: 32 },
} as const;

/** Longueurs par défaut, en largeurs d'épaules. */
const DEFAULT_LEN = { upper: 0.75, fore: 0.7, thigh: 1.1, shin: 1.05, hand: 0.28, foot: 0.45 };
type Seg = keyof typeof DEFAULT_LEN;

/** Largeur d'épaules réelle supposée (m), pour convertir décalages et descente. */
const SHOULDER_M = 0.36;
/** Part de la profondeur estimée (raccourcissement) appliquée aux membres. */
const DEPTH_GAIN = 0.6;
const MIN_VIS = 0.5;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/**
 * Filtre « One Euro » (Casiez et al.) : lisse fort quand le point bouge peu (supprime le tremblement),
 * presque pas quand il bouge vite (pas de retard sur un coup).
 */
class OneEuro {
  private x: number | null = null;
  private dx = 0;
  minCutoff: number;
  beta: number;
  constructor(minCutoff: number, beta: number) {
    this.minCutoff = minCutoff;
    this.beta = beta;
  }
  private static alpha(cutoff: number, dt: number) {
    const r = 2 * Math.PI * cutoff * dt;
    return r / (r + 1);
  }
  filter(v: number, dt: number) {
    if (this.x === null || dt <= 0) {
      this.x = v;
      return v;
    }
    const d = (v - this.x) / dt;
    this.dx += OneEuro.alpha(1, dt) * (d - this.dx);
    const a = OneEuro.alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt);
    this.x += a * (v - this.x);
    return this.x;
  }
}

/** Lisse les 33 points (x, y, z) ; la vitesse est ramenée à la taille du corps à l'image. */
export class PointSmoother {
  private f: OneEuro[] = [];
  private last = -1;
  reset() {
    this.f = [];
    this.last = -1;
  }
  push(points: number[], t: number, scale: number): number[] {
    const dt = this.last < 0 ? 0 : Math.min(0.2, (t - this.last) / 1000);
    this.last = t;
    const out = points.slice();
    // beta en « largeurs d'épaules » : même comportement quelle que soit ta distance au téléphone.
    const beta = 0.6 / Math.max(scale, 1);
    for (let i = 0; i < points.length; i++) {
      if (i % 4 === 3) continue; // visibilité : telle quelle
      if (!this.f[i]) this.f[i] = new OneEuro(1.2, beta);
      this.f[i].beta = beta;
      out[i] = this.f[i].filter(points[i], dt);
    }
    return out;
  }
}

export class BodyTracker {
  private len: Record<`${Arm}${Seg}`, number> = {} as any;
  private sign: Record<string, number> = {};
  private ref: { x: number; nose: number } | null = null;
  private smoother = new PointSmoother();

  reset() {
    this.len = {} as any;
    this.sign = {};
    this.ref = null;
    this.smoother.reset();
  }

  /**
   * Longueur apprise d'un segment : monte doucement vers ce qui est vu à l'écran (un point mal placé
   * ne la fait pas exploser), plafonnée à 1,4 × le défaut, et revient lentement vers le défaut.
   */
  private learn(key: `${Arm}${Seg}`, seen: number, def: number) {
    const cur = this.len[key] ?? def;
    const next = clamp(seen > cur ? cur + (Math.min(seen, def * 1.4) - cur) * 0.05 : cur - (cur - def) * 0.002, def, def * 1.4);
    this.len[key] = next;
    return next;
  }

  /**
   * `initSign` : sens par défaut tant que z n'est pas net (+1 vers l'avant ; −1 pour le tibia, qui
   * part vers l'arrière quand le genou plie). La profondeur est atténuée (DEPTH_GAIN) : elle reste un
   * indice, et le pli visible à l'image (coude, genou) n'est pas effacé.
   */
  private dir(a: Vec, b: Vec, s: number, key: `${Arm}${Seg}`, def: number, forwardBias: number, initSign = 1): Dir {
    const dx = (b.x - a.x) / s;
    const dy = (b.y - a.y) / s;
    const d2 = Math.hypot(dx, dy);
    const L = this.learn(key, d2, def);
    const depth = d2 < L ? Math.sqrt(L * L - d2 * d2) * DEPTH_GAIN : 0;
    // z ML Kit : plus petit = plus près de la caméra = vers l'adversaire.
    // Avant / arrière avec hystérésis : il faut un indice net pour basculer (sinon ça clignote).
    const zHint = (a.z - b.z) / s + forwardBias;
    const prev = this.sign[key] ?? initSign;
    const sign = prev > 0 ? (zHint < -0.2 ? -1 : 1) : zHint > 0.2 ? 1 : -1;
    this.sign[key] = sign;
    const z = sign * depth;
    const x = -dx;
    const y = -dy;
    const n = Math.hypot(x, y, z) || 1;
    return { x: x / n, y: y / n, z: z / n };
  }

  /** `t` en ms (horodatage de l'image) : sert au lissage. */
  push(raw: number[], t = 0): BodyPose | null {
    if (!raw || raw.length < 33 * 4) return null;
    const R = (i: number) => pt(raw, i);
    if (R(J.sh.L).v < MIN_VIS || R(J.sh.R).v < MIN_VIS) return null;
    // Échelle : largeur d'épaules, mais quand tu te tournes elle rétrécit ; la hauteur du buste
    // (épaules → hanches) ne change pas, on prend la plus grande des deux.
    const scale = (pts: number[]) => {
      const a = pt(pts, J.sh.L);
      const b = pt(pts, J.sh.R);
      const w = Math.hypot(a.x - b.x, a.y - b.y);
      const hl = pt(pts, J.hip.L);
      const hr = pt(pts, J.hip.R);
      if (hl.v < MIN_VIS || hr.v < MIN_VIS) return w;
      const torso = Math.hypot((a.x + b.x - hl.x - hr.x) / 2, (a.y + b.y - hl.y - hr.y) / 2);
      return Math.max(w, torso / 1.45);
    };
    const points = this.smoother.push(raw, t, scale(raw));
    const P = (i: number) => pt(points, i);
    const ls = P(J.sh.L);
    const rs = P(J.sh.R);
    const s = scale(points);
    if (s < 8) return null;
    const seen = (...v: Vec[]) => v.every((p) => p.v >= MIN_VIS);

    const arms = { L: null, R: null } as BodyPose['arms'];
    const legs = { L: null, R: null } as BodyPose['legs'];
    const hands = { L: null, R: null } as BodyPose['hands'];
    const feet = { L: null, R: null } as BodyPose['feet'];
    for (const a of ['L', 'R'] as Arm[]) {
      const sh = P(J.sh[a]);
      const el = P(J.el[a]);
      const wr = P(J.wr[a]);
      if (seen(el, wr)) {
        arms[a] = {
          upper: this.dir(sh, el, s, `${a}upper`, DEFAULT_LEN.upper, 0.1),
          fore: this.dir(el, wr, s, `${a}fore`, DEFAULT_LEN.fore, 0),
        };
      }
      const pk = P(J.pinky[a]);
      const ix = P(J.index[a]);
      if (seen(wr, pk, ix)) {
        const tip = { x: (pk.x + ix.x) / 2, y: (pk.y + ix.y) / 2, z: (pk.z + ix.z) / 2, v: 1 };
        hands[a] = this.dir(wr, tip, s, `${a}hand`, DEFAULT_LEN.hand, 0.1);
      }
      const hl = P(J.heel[a]);
      const tp = P(J.toe[a]);
      if (seen(hl, tp)) feet[a] = this.dir(hl, tp, s, `${a}foot`, DEFAULT_LEN.foot, 0.3);
      const hp = P(J.hip[a]);
      const kn = P(J.knee[a]);
      const an = P(J.ank[a]);
      if (seen(hp, kn, an)) {
        legs[a] = {
          thigh: this.dir(hp, kn, s, `${a}thigh`, DEFAULT_LEN.thigh, 0.1),
          shin: this.dir(kn, an, s, `${a}shin`, DEFAULT_LEN.shin, -0.15, -1),
        };
      }
    }

    // Buste : rotation d'après la profondeur des épaules, inclinaison d'après la pente de la ligne d'épaules.
    const yaw = clamp(Math.atan2(((ls.z - rs.z) / s) * 0.5, 1), -0.7, 0.7);
    const roll = clamp(Math.atan2(rs.y - ls.y, Math.abs(ls.x - rs.x)), -0.5, 0.5);

    // Déplacements : référence debout apprise (se redresser la remonte vite, se baisser la fait à peine bouger).
    const cx = (ls.x + rs.x) / 2;
    const nose = P(J.nose);
    const ny = nose.v >= MIN_VIS ? nose.y : (ls.y + rs.y) / 2 - 0.6 * s;
    if (!this.ref) this.ref = { x: cx, nose: ny };
    else {
      this.ref.x += (cx - this.ref.x) * 0.01;
      this.ref.nose = ny < this.ref.nose ? this.ref.nose + (ny - this.ref.nose) * 0.3 : this.ref.nose + (ny - this.ref.nose) * 0.005;
    }
    const shift = clamp((-(cx - this.ref.x) / s) * SHOULDER_M, -0.5, 0.5);
    const drop = clamp(((ny - this.ref.nose) / s) * SHOULDER_M, 0, 0.45);

    // Tête : nez par rapport au milieu des oreilles (image en miroir : sa droite est à droite de l'image).
    let head: BodyPose['head'] = null;
    const le = P(J.ear.L);
    const re = P(J.ear.R);
    if (seen(nose, le, re)) {
      const ed = Math.max(Math.hypot(le.x - re.x, le.y - re.y), 0.25 * s);
      const mx = (le.x + re.x) / 2;
      const my = (le.y + re.y) / 2;
      head = {
        yaw: Math.asin(clamp((nose.x - mx) / (ed * 0.7), -1, 1)) * 0.8,
        pitch: clamp(((nose.y - my) / ed - 0.2) * 1.2, -0.6, 0.6),
        roll: clamp(Math.atan2(re.y - le.y, Math.abs(le.x - re.x)), -0.5, 0.5),
      };
    }

    return { arms, legs, hands, feet, head, yaw, roll, shift, drop };
  }
}
