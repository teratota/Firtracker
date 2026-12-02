import type { OffProduct } from './openFoodFacts';

/**
 * Note santé FitTracker (0–100), calcul transparent inspiré des applis de scan :
 *  - 60 pts : qualité nutritionnelle (points du Nutri-Score, recalculés si absents) ;
 *  - 30 pts : additifs (pénalité selon le niveau de risque, voir ADDITIVES) ;
 *  - 10 pts : agriculture biologique.
 * Un additif à risque élevé plafonne la note à 49.
 * Ce n'est pas un avis médical : une aide pour comparer des produits entre eux.
 */

export type Risk = 'eleve' | 'modere' | 'faible';

/** Additifs controversés (avis ANSES/EFSA, CIRC, études épidémiologiques) — liste non exhaustive. */
export const ADDITIVES: Record<string, { name: string; risk: Risk }> = {
  e171: { name: 'Dioxyde de titane', risk: 'eleve' },
  e249: { name: 'Nitrite de potassium', risk: 'eleve' },
  e250: { name: 'Nitrite de sodium', risk: 'eleve' },
  e251: { name: 'Nitrate de sodium', risk: 'eleve' },
  e252: { name: 'Nitrate de potassium', risk: 'eleve' },
  e320: { name: 'BHA', risk: 'eleve' },
  e321: { name: 'BHT', risk: 'modere' },
  e102: { name: 'Tartrazine', risk: 'modere' },
  e104: { name: 'Jaune de quinoléine', risk: 'modere' },
  e110: { name: 'Jaune orangé S', risk: 'modere' },
  e122: { name: 'Azorubine', risk: 'modere' },
  e124: { name: 'Ponceau 4R', risk: 'modere' },
  e129: { name: 'Rouge allura', risk: 'modere' },
  e150c: { name: 'Caramel ammoniacal', risk: 'modere' },
  e150d: { name: 'Caramel au sulfite d’ammonium', risk: 'modere' },
  e220: { name: 'Dioxyde de soufre', risk: 'modere' },
  e221: { name: 'Sulfite de sodium', risk: 'modere' },
  e223: { name: 'Disulfite de sodium', risk: 'modere' },
  e224: { name: 'Disulfite de potassium', risk: 'modere' },
  e338: { name: 'Acide phosphorique', risk: 'modere' },
  e339: { name: 'Phosphates de sodium', risk: 'modere' },
  e340: { name: 'Phosphates de potassium', risk: 'modere' },
  e341: { name: 'Phosphates de calcium', risk: 'faible' },
  e407: { name: 'Carraghénanes', risk: 'modere' },
  e433: { name: 'Polysorbate 80', risk: 'modere' },
  e450: { name: 'Diphosphates', risk: 'modere' },
  e451: { name: 'Triphosphates', risk: 'modere' },
  e452: { name: 'Polyphosphates', risk: 'modere' },
  e466: { name: 'Carboxyméthylcellulose', risk: 'modere' },
  e471: { name: 'Mono- et diglycérides d’acides gras', risk: 'faible' },
  e621: { name: 'Glutamate monosodique', risk: 'faible' },
  e950: { name: 'Acésulfame K', risk: 'modere' },
  e951: { name: 'Aspartame', risk: 'modere' },
  e955: { name: 'Sucralose', risk: 'modere' },
};

export interface Point {
  label: string;
  detail: string;
  icon: string; // nom Ionicons
}

export interface HealthScore {
  score: number;
  label: 'Excellent' | 'Bon' | 'Médiocre' | 'Mauvais';
  color: string;
  nutrition: number; // /60
  additivesScore: number; // /30
  organic: boolean;
  capped: boolean;
  positives: Point[];
  negatives: Point[];
  additives: { code: string; name: string; risk: Risk }[];
  /** Note calculée avec des données incomplètes. */
  partial: boolean;
}

export const SCORE_COLORS = { Excellent: '#1E9E4A', Bon: '#7CC242', Médiocre: '#F0932B', Mauvais: '#E0443E' } as const;
export const NUTRISCORE_COLORS: Record<string, string> = {
  a: '#038141',
  b: '#85BB2F',
  c: '#FECB02',
  d: '#EE8100',
  e: '#E63E11',
};

const steps = (v: number, thresholds: number[]) => thresholds.filter((t) => v > t).length;

/** Points FSA du Nutri-Score (algorithme « aliments solides » 2017), si Open Food Facts n'en fournit pas. */
export function fsaPoints(p: Record<string, number>, fruitsPct = 0): number | null {
  if (p.kcal === undefined || p.sucres === undefined || p.ags === undefined || p.sel === undefined) return null;
  const kj = p.kcal * 4.184;
  const sodiumMg = (p.sel / 2.5) * 1000;
  const neg =
    steps(kj, [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350]) +
    steps(p.sucres, [4.5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45]) +
    steps(p.ags, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) +
    steps(sodiumMg, [90, 180, 270, 360, 450, 540, 630, 720, 810, 900]);
  const fruit = fruitsPct > 80 ? 5 : fruitsPct > 60 ? 2 : fruitsPct > 40 ? 1 : 0;
  const fibre = steps(p.fibres ?? 0, [0.9, 1.9, 2.8, 3.7, 4.7]);
  const prot = steps(p.prot ?? 0, [1.6, 3.2, 4.8, 6.4, 8.0]);
  return neg >= 11 && fruit < 5 ? neg - fibre - fruit : neg - fibre - fruit - prot;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const f1 = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');

export function computeHealthScore(p: OffProduct): HealthScore {
  const v = p.per100;
  const isWater = p.categories.some((c) => /waters$|^en:waters/.test(c)) && (v.kcal ?? 0) < 1;
  let partial = false;

  // --- Nutrition (60) ---
  let pts = p.nutriscoreScore;
  if (pts === null) {
    pts = fsaPoints(v, p.fruitsPct ?? 0);
    if (pts === null) partial = true;
  }
  let nutrition: number;
  if (isWater) nutrition = 60;
  else if (pts === null) {
    // Sans valeurs : on se rabat sur la lettre, sinon note neutre.
    const g = p.nutriscoreGrade;
    nutrition = g ? { a: 54, b: 44, c: 32, d: 18, e: 6 }[g as 'a'] ?? 30 : 30;
  } else if (p.isBeverage) nutrition = clamp(60 - (pts / 12) * 60, 0, 60);
  else nutrition = clamp(((18 - pts) / 24) * 60, 0, 60); // -6 pts → 60 ; 18 pts (E) → 0

  // --- Additifs (30) ---
  const additives = p.additives
    .map((code) => ({ code: code.toUpperCase(), ...(ADDITIVES[code] ?? { name: '', risk: 'faible' as Risk }) }))
    .sort((a, b) => ['eleve', 'modere', 'faible'].indexOf(a.risk) - ['eleve', 'modere', 'faible'].indexOf(b.risk));
  const high = additives.filter((a) => a.risk === 'eleve').length;
  const moderate = additives.filter((a) => a.risk === 'modere').length;
  const additivesScore = clamp(30 - high * 15 - moderate * 6, 0, 30);

  // --- Bio (10) ---
  const organic = p.labels.some((l) => /organic|biologique|^fr:ab-/.test(l));

  let score = Math.round(nutrition + additivesScore + (organic ? 10 : 0));
  const capped = high > 0 && score > 49;
  if (capped) score = 49;
  const label: HealthScore['label'] = score >= 75 ? 'Excellent' : score >= 50 ? 'Bon' : score >= 25 ? 'Médiocre' : 'Mauvais';

  // --- Points positifs / négatifs (seuils « feux tricolores », boissons à part) ---
  const pos: Point[] = [];
  const neg: Point[] = [];
  const bev = p.isBeverage;
  const unit = bev ? '100 ml' : '100 g';
  if (v.kcal !== undefined) {
    const [lo, hi, vhi] = bev ? [14, 35, 60] : [160, 360, 560];
    const d = `${Math.round(v.kcal)} kcal / ${unit}`;
    if (v.kcal <= lo) pos.push({ label: 'Peu calorique', detail: d, icon: 'flame-outline' });
    else if (v.kcal > vhi) neg.push({ label: 'Très calorique', detail: d, icon: 'flame' });
    else if (v.kcal > hi) neg.push({ label: 'Calorique', detail: d, icon: 'flame' });
  }
  if (v.sucres !== undefined) {
    const [lo, hi, vhi] = bev ? [2.5, 6.3, 11] : [5, 12.5, 22.5];
    const d = `${f1(v.sucres)} g`;
    if (v.sucres <= lo) pos.push({ label: 'Peu sucré', detail: d, icon: 'cube-outline' });
    else if (v.sucres > vhi) neg.push({ label: 'Très sucré', detail: d, icon: 'cube' });
    else if (v.sucres > hi) neg.push({ label: 'Sucré', detail: d, icon: 'cube' });
  }
  if (v.ags !== undefined) {
    const [lo, hi] = bev ? [0.75, 2.5] : [1.5, 5];
    const d = `${f1(v.ags)} g`;
    if (v.ags <= lo) pos.push({ label: 'Peu de graisses saturées', detail: d, icon: 'water-outline' });
    else if (v.ags > hi) neg.push({ label: 'Trop de graisses saturées', detail: d, icon: 'water' });
  }
  if (v.sel !== undefined && !isWater) {
    const [lo, mid, hi] = bev ? [0.3, 0.5, 0.75] : [0.3, 0.9, 1.5];
    const d = `${f1(v.sel)} g`;
    if (v.sel <= lo) pos.push({ label: 'Peu salé', detail: d, icon: 'shield-checkmark-outline' });
    else if (v.sel > hi) neg.push({ label: 'Trop salé', detail: d, icon: 'alert-circle' });
    else if (v.sel > mid) neg.push({ label: 'Un peu salé', detail: d, icon: 'alert-circle-outline' });
  }
  if ((v.fibres ?? 0) >= 3) pos.push({ label: v.fibres! >= 6 ? 'Riche en fibres' : 'Source de fibres', detail: `${f1(v.fibres!)} g`, icon: 'leaf' });
  if (!bev && (v.prot ?? 0) >= 8)
    pos.push({ label: v.prot! >= 12 ? 'Riche en protéines' : 'Bonne source de protéines', detail: `${f1(v.prot!)} g`, icon: 'barbell' });
  if ((p.fruitsPct ?? 0) >= 40) pos.push({ label: 'Fruits, légumes, noix', detail: `${Math.round(p.fruitsPct!)} %`, icon: 'nutrition' });
  if (p.nova === 4) neg.push({ label: 'Ultra-transformé', detail: 'NOVA 4', icon: 'construct' });
  if (p.nova === 1) pos.push({ label: 'Brut ou peu transformé', detail: 'NOVA 1', icon: 'sparkles' });
  if (high + moderate > 0)
    neg.push({
      label: high > 0 ? 'Additifs à éviter' : 'Additifs à limiter',
      detail: `${high + moderate} controversé${high + moderate > 1 ? 's' : ''}`,
      icon: 'flask',
    });
  else pos.push({ label: additives.length ? 'Additifs sans risque connu' : 'Sans additif', detail: `${additives.length}`, icon: 'flask-outline' });
  if (organic) pos.push({ label: 'Bio', detail: 'label', icon: 'leaf-outline' });

  return {
    score,
    label,
    color: SCORE_COLORS[label],
    nutrition: Math.round(nutrition),
    additivesScore: Math.round(additivesScore),
    organic,
    capped,
    positives: pos,
    negatives: neg,
    additives,
    partial: partial || Object.keys(v).length < 4,
  };
}
