/**
 * Recherche d'un produit par code-barres dans Open Food Facts (base ouverte, licence ODbL).
 * https://world.openfoodfacts.org — aucune clé d'API nécessaire.
 */

export interface OffProduct {
  code: string;
  name: string;
  brand: string | null;
  quantity: string | null;
  imageUrl: string | null;
  /** Valeurs pour 100 g / 100 ml (mêmes clés que Ciqual / Mes aliments). */
  per100: Record<string, number>;
  servingG: number | null;
  nutriscoreGrade: string | null; // a…e
  nutriscoreScore: number | null; // points FSA (-15…40)
  nova: number | null; // 1…4
  additives: string[]; // ['e250', 'e330'…]
  labels: string[];
  categories: string[];
  /** Dernière catégorie lisible (ex. « Pâtes à tartiner aux noisettes »). */
  categoryName: string | null;
  isBeverage: boolean;
  fruitsPct: number | null;
  ingredients: string | null;
  allergens: string[];
  /** « Peut contenir des traces de… » ; absent des fiches enregistrées avant l'ajout de ce champ. */
  traces?: string[];
}

export const FIELDS = [
  'code',
  'product_name',
  'product_name_fr',
  'generic_name_fr',
  'brands',
  'quantity',
  'image_front_small_url',
  'image_front_url',
  'nutriments',
  'nutriscore_grade',
  'nutriscore_score',
  'nova_group',
  'additives_tags',
  'labels_tags',
  'categories_tags',
  'categories',
  'serving_quantity',
  'ingredients_text_fr',
  'ingredients_text',
  'allergens_tags',
  'traces_tags',
].join(',');

export class OffError extends Error {
  kind: 'notfound' | 'network';
  constructor(kind: 'notfound' | 'network', message: string) {
    super(message);
    this.kind = kind;
  }
}

/** Vérifie la clé de contrôle d'un EAN-13 / EAN-8 / UPC-A (évite les lectures erronées). */
export function isValidBarcode(code: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split('').map(Number);
  const check = digits.pop()!;
  let sum = 0;
  digits.reverse().forEach((d, i) => (sum += d * (i % 2 === 0 ? 3 : 1)));
  return (10 - (sum % 10)) % 10 === check;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

/** ['en:milk', 'fr:avoine'] → ['milk', 'avoine'] */
const stripLang = (tags: unknown): string[] =>
  (Array.isArray(tags) ? tags : []).map((t) => String(t).replace(/^[a-z]{2}:/, ''));

const NUTRIMENTS: [string, string][] = [
  ['kcal', 'energy-kcal_100g'],
  ['prot', 'proteins_100g'],
  ['gluc', 'carbohydrates_100g'],
  ['sucres', 'sugars_100g'],
  ['lip', 'fat_100g'],
  ['ags', 'saturated-fat_100g'],
  ['fibres', 'fiber_100g'],
  ['sel', 'salt_100g'],
  ['calcium', 'calcium_100g'],
  ['fer', 'iron_100g'],
];

export function parseOffProduct(code: string, p: any): OffProduct {
  const n = p?.nutriments ?? {};
  const per100: Record<string, number> = {};
  for (const [k, off] of NUTRIMENTS) {
    const v = num(n[off]);
    if (v !== null && v >= 0) per100[k] = k === 'calcium' || k === 'fer' ? v * 1000 : v; // g → mg
  }
  if (per100.kcal === undefined) {
    const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g']);
    if (kj !== null) per100.kcal = kj / 4.184;
  }
  if (per100.sel === undefined) {
    const na = num(n['sodium_100g']);
    if (na !== null) per100.sel = na * 2.5;
  }
  const categories: string[] = Array.isArray(p?.categories_tags) ? p.categories_tags : [];
  const isBeverage =
    categories.includes('en:beverages') &&
    !categories.some((c) => /plant-based-milk|milks|dairy|yogurt|soups/.test(c));
  const grade = typeof p?.nutriscore_grade === 'string' && /^[a-e]$/.test(p.nutriscore_grade) ? p.nutriscore_grade : null;
  const name =
    String(p?.product_name_fr || p?.product_name || p?.generic_name_fr || '').trim() || `Produit ${code}`;
  const brand = String(p?.brands || '').split(',')[0].trim() || null;
  return {
    code,
    name,
    brand,
    quantity: p?.quantity ? String(p.quantity) : null,
    imageUrl: p?.image_front_small_url || p?.image_front_url || null,
    per100,
    servingG: num(p?.serving_quantity),
    nutriscoreGrade: grade,
    nutriscoreScore: grade ? num(p?.nutriscore_score) : null,
    nova: num(p?.nova_group),
    additives: (Array.isArray(p?.additives_tags) ? p.additives_tags : [])
      .map((t: string) => String(t).replace(/^en:/, '').toLowerCase())
      .filter((t: string) => /^e\d/.test(t)),
    labels: Array.isArray(p?.labels_tags) ? p.labels_tags : [],
    categories,
    categoryName:
      String(p?.categories || '')
        .split(',')
        .map((c: string) => c.trim().replace(/^[a-z]{2}:/, ''))
        .filter(Boolean)
        .pop() || null,
    isBeverage,
    fruitsPct: num(n['fruits-vegetables-nuts-estimate-from-ingredients_100g']) ?? num(n['fruits-vegetables-nuts_100g']),
    ingredients: String(p?.ingredients_text_fr || p?.ingredients_text || '').trim() || null,
    allergens: stripLang(p?.allergens_tags),
    traces: stripLang(p?.traces_tags),
  };
}

export async function fetchOffProduct(code: string, timeoutMs = 12000): Promise<OffProduct> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}&lc=fr`, {
      headers: { 'User-Agent': 'FitTracker/1.9 (Android; appli perso hors-ligne)' },
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new OffError('network', 'Pas de connexion à Open Food Facts');
  } finally {
    clearTimeout(t);
  }
  if (res.status === 404) throw new OffError('notfound', 'Produit inconnu');
  if (!res.ok) throw new OffError('network', `Open Food Facts indisponible (${res.status})`);
  const json: any = await res.json();
  if (json?.status !== 1 || !json.product) throw new OffError('notfound', 'Produit inconnu');
  return parseOffProduct(code, json.product);
}

/** Recherche par nom (quand le code-barres est illisible ou absent), produits vendus en France en priorité. */
export async function searchOffByName(query: string, timeoutMs = 15000): Promise<OffProduct[]> {
  const params = [
    `search_terms=${encodeURIComponent(query.trim())}`,
    'search_simple=1',
    'action=process',
    'json=1',
    'page_size=30',
    'sort_by=unique_scans_n',
    'tagtype_0=countries',
    'tag_contains_0=contains',
    'tag_0=france',
    `fields=${FIELDS}`,
    'lc=fr',
  ].join('&');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?${params}`, {
      headers: { 'User-Agent': 'FitTracker/1.12 (Android; appli perso hors-ligne)' },
      signal: ctrl.signal,
    });
  } catch {
    throw new OffError('network', 'Pas de connexion à Open Food Facts');
  } finally {
    clearTimeout(t);
  }
  if (!res.ok) throw new OffError('network', `Open Food Facts indisponible (${res.status})`);
  const json: any = await res.json();
  const products: any[] = Array.isArray(json?.products) ? json.products : [];
  return products
    .filter((p) => p?.code && (p.product_name_fr || p.product_name))
    .map((p) => parseOffProduct(String(p.code), p));
}
