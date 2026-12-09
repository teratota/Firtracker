/** Calculateur de disques : quels disques mettre de chaque côté de la barre. Sans dépendance. */

export const ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
export const BARS = [20, 15, 10, 7];

export interface PlatePrefs {
  bar: number;
  plates: number[];
}

export const DEFAULT_PLATES: PlatePrefs = { bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25] };

export interface PlateResult {
  /** Disques d'un côté, du plus lourd au plus léger. */
  perSide: number[];
  /** Charge réellement obtenue. */
  total: number;
  /** Écart avec la charge demandée (0 si exacte). */
  missing: number;
}

/** Glouton du plus lourd au plus léger (exact avec les jeux de disques standard). */
export function platesFor(target: number, p: PlatePrefs): PlateResult | null {
  if (!(target > p.bar)) return null;
  let side = Math.round(((target - p.bar) / 2) * 1000) / 1000;
  const perSide: number[] = [];
  for (const plate of [...p.plates].sort((a, b) => b - a)) {
    while (side + 1e-9 >= plate) {
      perSide.push(plate);
      side = Math.round((side - plate) * 1000) / 1000;
    }
  }
  const total = Math.round((p.bar + perSide.reduce((t, x) => t + x, 0) * 2) * 100) / 100;
  return { perSide, total, missing: Math.round((target - total) * 100) / 100 };
}

const fmt = (x: number) => String(x).replace('.', ',');

/** « 20 + 5 + 1,25 » ou « 2 × 20 + 2,5 » */
export function platesLabel(list: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < list.length; ) {
    let j = i;
    while (j < list.length && list[j] === list[i]) j++;
    parts.push(j - i > 1 ? `${j - i} × ${fmt(list[i])}` : fmt(list[i]));
    i = j;
  }
  return parts.join(' + ');
}
