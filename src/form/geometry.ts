/** Outils géométriques et de signal pour l'analyse de mouvement (purs, testables sans téléphone). */

export interface P {
  x: number;
  y: number;
}

/** Angle ABC en degrés (0–180). */
export function angle(a: P, b: P, c: P): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!n) return 180;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / n));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Angle du segment from→to par rapport à la verticale montante, en degrés, signé :
 * positif quand « to » est en avant de « from » (dans le sens où regarde la personne).
 */
export function fromVertical(from: P, to: P, facing: 1 | -1): number {
  const dx = (to.x - from.x) * facing;
  const up = from.y - to.y; // y de l'image vers le bas
  return (Math.atan2(dx, up) * 180) / Math.PI;
}

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))));
  return s[i];
}

/** Moyenne glissante centrée (fenêtre impaire). */
export function smooth(values: number[], window: number): number[] {
  const h = Math.floor(window / 2);
  return values.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - h); j <= Math.min(values.length - 1, i + h); j++) {
      sum += values[j];
      n++;
    }
    return sum / n;
  });
}

/** Dérivée (différence centrée), en unités par seconde. */
export function derivative(values: number[], times: number[]): number[] {
  const n = values.length;
  return values.map((_, i) => {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dt = (times[b] - times[a]) / 1000;
    return dt > 0 ? (values[b] - values[a]) / dt : 0;
  });
}

/** Remplit les trous (null) par interpolation linéaire ; les bords prennent la valeur connue la plus proche. */
export function fillGaps(values: (number | null)[]): number[] {
  const out: number[] = new Array(values.length).fill(0);
  let prev = -1;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v == null) continue;
    if (prev === -1) for (let k = 0; k < i; k++) out[k] = v;
    else for (let k = prev + 1; k < i; k++) out[k] = values[prev]! + ((v - values[prev]!) * (k - prev)) / (i - prev);
    out[i] = v;
    prev = i;
  }
  if (prev >= 0) for (let k = prev + 1; k < values.length; k++) out[k] = values[prev]!;
  return out;
}
