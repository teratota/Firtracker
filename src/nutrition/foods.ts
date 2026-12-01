/**
 * Base d'aliments hors-ligne : table Ciqual 2025 de l'Anses (open data).
 * Source : Anses. 2025. Table de composition nutritionnelle des aliments Ciqual. https://ciqual.anses.fr/
 * Valeurs pour 100 g de partie comestible. Fichier généré par scripts/ciqual_build.py.
 */

// eslint-disable-next-line @typescript-eslint/no-var-requires
const RAW = require('../data/ciqual.json') as {
  source: string;
  fields: string[];
  groups: string[];
  foods: (number | string | null)[][];
};

export const NUTRIENTS = [
  { key: 'kcal', label: 'Énergie', unit: 'kcal', dec: 0, main: true },
  { key: 'prot', label: 'Protéines', unit: 'g', dec: 1, main: true },
  { key: 'gluc', label: 'Glucides', unit: 'g', dec: 1, main: true },
  { key: 'sucres', label: 'dont sucres', unit: 'g', dec: 1, main: true, sub: true },
  { key: 'lip', label: 'Lipides', unit: 'g', dec: 1, main: true },
  { key: 'ags', label: 'dont AG saturés', unit: 'g', dec: 1, main: true, sub: true },
  { key: 'fibres', label: 'Fibres', unit: 'g', dec: 1, main: true },
  { key: 'sel', label: 'Sel', unit: 'g', dec: 2, main: true },
  { key: 'chol', label: 'Cholestérol', unit: 'mg', dec: 0 },
  { key: 'calcium', label: 'Calcium', unit: 'mg', dec: 0 },
  { key: 'fer', label: 'Fer', unit: 'mg', dec: 1 },
  { key: 'magnesium', label: 'Magnésium', unit: 'mg', dec: 0 },
  { key: 'potassium', label: 'Potassium', unit: 'mg', dec: 0 },
  { key: 'vitC', label: 'Vitamine C', unit: 'mg', dec: 1 },
  { key: 'vitD', label: 'Vitamine D', unit: 'µg', dec: 1 },
  { key: 'vitB12', label: 'Vitamine B12', unit: 'µg', dec: 1 },
] as const;

export type NutrientKey = (typeof NUTRIENTS)[number]['key'];
/** Valeurs nutritionnelles ; null = donnée absente de la table. */
export type Nutrients = Record<NutrientKey, number | null>;

export interface Food {
  code: number;
  name: string;
  group: string;
  /** Pour 100 g. */
  per100: Nutrients;
}

export const CIQUAL_SOURCE = RAW.source;

const FIELD_INDEX = RAW.fields.map((f) => f as NutrientKey);

export const FOODS: Food[] = RAW.foods.map((row) => {
  const per100 = {} as Nutrients;
  FIELD_INDEX.forEach((k, i) => {
    const v = row[3 + i];
    per100[k] = typeof v === 'number' ? v : null;
  });
  return { code: row[0] as number, name: row[1] as string, group: RAW.groups[row[2] as number], per100 };
});

const BY_CODE = new Map(FOODS.map((f) => [f.code, f]));

export function getFood(code: number): Food | undefined {
  return BY_CODE.get(code);
}

export const normalize = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const SEARCH_INDEX = FOODS.map((f) => ({ food: f, text: normalize(f.name), words: normalize(f.name).split(' ') }));

function stem(w: string): string {
  return w.length > 3 ? w.replace(/(es|s|x)$/, '') : w;
}

/** Recherche : tous les mots doivent apparaître (préfixe accepté, pluriels tolérés). */
export function searchFoods(query: string, limit = 40): Food[] {
  const terms = normalize(query).split(' ').filter(Boolean).map(stem);
  if (terms.length === 0) return [];
  const scored: { food: Food; score: number }[] = [];
  for (const e of SEARCH_INDEX) {
    let score = 0;
    let ok = true;
    for (const t of terms) {
      const idx = e.words.findIndex((w) => w.startsWith(t));
      if (idx < 0) {
        ok = false;
        break;
      }
      score += idx === 0 ? 3 : 1; // bonus si le mot est en tête du nom
    }
    if (!ok) continue;
    // Préférer les noms courts / génériques.
    score -= e.text.length / 60;
    scored.push({ food: e.food, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.food);
}

/** Recherche souple : au moins un des mots-clés ; classement par nombre de mots trouvés. */
export function searchFoodsAny(keywords: string[], limit = 20): Food[] {
  const terms = [...new Set(keywords.flatMap((k) => normalize(k).split(' ')).filter((t) => t.length > 2).map(stem))];
  if (terms.length === 0) return [];
  const scored: { food: Food; score: number }[] = [];
  for (const e of SEARCH_INDEX) {
    let hits = 0;
    for (const t of terms) if (e.words.some((w) => w.startsWith(t))) hits++;
    if (hits === 0) continue;
    scored.push({ food: e.food, score: hits * 10 + (e.words[0].startsWith(terms[0]) ? 3 : 0) - e.text.length / 60 });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.food);
}

export function emptyNutrients(): Nutrients {
  const n = {} as Nutrients;
  for (const { key } of NUTRIENTS) n[key] = 0;
  return n;
}

/** Valeurs pour `grams` g d'un aliment. */
export function nutrientsFor(food: Food, grams: number): Nutrients {
  const n = {} as Nutrients;
  for (const { key } of NUTRIENTS) {
    const v = food.per100[key];
    n[key] = v === null ? null : (v * grams) / 100;
  }
  return n;
}

export interface Ingredient {
  code: number;
  grams: number;
}

export interface DishTotals {
  totals: Nutrients;
  weight: number;
  /** Nutriments pour lesquels au moins un ingrédient n'a pas de valeur (total sous-estimé). */
  incomplete: Set<NutrientKey>;
}

export function dishTotals(ingredients: Ingredient[]): DishTotals {
  const totals = emptyNutrients();
  const incomplete = new Set<NutrientKey>();
  let weight = 0;
  for (const ing of ingredients) {
    const food = getFood(ing.code);
    if (!food || !(ing.grams > 0)) continue;
    weight += ing.grams;
    const n = nutrientsFor(food, ing.grams);
    for (const { key } of NUTRIENTS) {
      const v = n[key];
      if (v === null) incomplete.add(key);
      else totals[key] = (totals[key] ?? 0) + v;
    }
  }
  return { totals, weight, incomplete };
}

export function formatNutrient(value: number | null, dec: number): string {
  if (value === null) return '—';
  const r = Math.round(value * 10 ** dec) / 10 ** dec;
  return r.toFixed(dec).replace('.', ',');
}
