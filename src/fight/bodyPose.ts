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
  hip: { L: 23, R: 24 },
  knee: { L: 25, R: 26 },
  ank: { L: 27, R: 28 },
} as const;

/** Longueurs par défaut, en largeurs d'épaules. */
const DEFAULT_LEN = { upper: 0.8, fore: 0.75, thigh: 1.25, shin: 1.2 };
type Seg = keyof typeof DEFAULT_LEN;

/** Largeur d'épaules réelle supposée (m), pour convertir décalages et descente. */
const SHOULDER_M = 0.36;
const MIN_VIS = 0.5;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class BodyTracker {
  private len: Record<`${Arm}${Seg}`, number> = {} as any;
  private ref: { x: number; nose: number } | null = null;

  reset() {
    this.len = {} as any;
    this.ref = null;
  }

  /** Longueur apprise d'un segment : max vu à l'écran (légèrement oublié), jamais sous le défaut. */
  private learn(key: `${Arm}${Seg}`, seen: number, def: number) {
    const cur = this.len[key] ?? def;
    const next = Math.max(def, seen > cur ? cur + (seen - cur) * 0.5 : cur - (cur - def) * 0.002);
    this.len[key] = next;
    return next;
  }

  private dir(a: Vec, b: Vec, s: number, key: `${Arm}${Seg}`, def: number, forwardBias: number): Dir {
    const dx = (b.x - a.x) / s;
    const dy = (b.y - a.y) / s;
    const d2 = Math.hypot(dx, dy);
    const L = this.learn(key, d2, def);
    const depth = d2 < L ? Math.sqrt(L * L - d2 * d2) : 0;
    // z ML Kit : plus petit = plus près de la caméra = vers l'adversaire.
    const zHint = (a.z - b.z) / s + forwardBias;
    const z = (zHint >= 0 ? 1 : -1) * depth;
    const x = -dx;
    const y = -dy;
    const n = Math.hypot(x, y, z) || 1;
    return { x: x / n, y: y / n, z: z / n };
  }

  push(points: number[]): BodyPose | null {
    if (!points || points.length < 33 * 4) return null;
    const P = (i: number) => pt(points, i);
    const ls = P(J.sh.L);
    const rs = P(J.sh.R);
    if (ls.v < MIN_VIS || rs.v < MIN_VIS) return null;
    const s = Math.hypot(ls.x - rs.x, ls.y - rs.y);
    if (s < 8) return null;
    const seen = (...v: Vec[]) => v.every((p) => p.v >= MIN_VIS);

    const arms = { L: null, R: null } as BodyPose['arms'];
    const legs = { L: null, R: null } as BodyPose['legs'];
    for (const a of ['L', 'R'] as Arm[]) {
      const sh = P(J.sh[a]);
      const el = P(J.el[a]);
      const wr = P(J.wr[a]);
      if (seen(el, wr)) {
        arms[a] = {
          upper: this.dir(sh, el, s, `${a}upper`, DEFAULT_LEN.upper, 0.15),
          fore: this.dir(el, wr, s, `${a}fore`, DEFAULT_LEN.fore, 0.15),
        };
      }
      const hp = P(J.hip[a]);
      const kn = P(J.knee[a]);
      const an = P(J.ank[a]);
      if (seen(hp, kn, an)) {
        legs[a] = {
          thigh: this.dir(hp, kn, s, `${a}thigh`, DEFAULT_LEN.thigh, 0.05),
          shin: this.dir(kn, an, s, `${a}shin`, DEFAULT_LEN.shin, -0.05),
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

    return { arms, legs, yaw, roll, shift, drop };
  }
}
