import { computeHealthScore, HealthScore } from './healthScore';
import { FIELDS, OffProduct, parseOffProduct } from './openFoodFacts';

/**
 * Alternatives mieux notées dans le même rayon : on cherche dans Open Food Facts des produits
 * populaires en France de la catégorie la plus précise du produit (puis de la catégorie parente
 * si besoin), on les note avec le même calcul, et on garde ceux qui font nettement mieux.
 */

export interface Alternative {
  product: OffProduct;
  score: HealthScore;
}

export interface AlternativesResult {
  items: Alternative[];
  /** Catégorie dans laquelle les alternatives ont été trouvées. */
  category: string | null;
}

const cache = new Map<string, AlternativesResult>();

/** Catégories trop larges pour proposer un produit « proche ». */
const TOO_BROAD = new Set([
  'en:plant-based-foods-and-beverages',
  'en:plant-based-foods',
  'en:beverages',
  'en:snacks',
  'en:sweet-snacks',
  'en:salty-snacks',
  'en:dairies',
  'en:meats-and-their-products',
  'en:breakfasts',
  'en:groceries',
  'en:condiments',
  'en:desserts',
  'en:frozen-foods',
  'en:fermented-foods',
  'en:fermented-milk-products',
  'en:cereals-and-potatoes',
  'en:spreads',
  'en:sweet-spreads',
  'en:meals',
  'en:sauces',
  'en:fruits-and-vegetables-based-foods',
]);

async function search(category: string, gradeFilter: boolean, timeoutMs = 12000): Promise<any[]> {
  const params = [
    `categories_tags=${encodeURIComponent(category)}`,
    'countries_tags=en:france',
    gradeFilter ? 'nutrition_grades_tags=a|b|c' : '',
    'sort_by=popularity_key',
    'page_size=40',
    `fields=${FIELDS}`,
    'lc=fr',
  ]
    .filter(Boolean)
    .join('&');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/search?${params}`, {
      headers: { 'User-Agent': 'FitTracker/1.11 (Android; appli perso hors-ligne)' },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`Open Food Facts ${res.status}`);
    const json: any = await res.json();
    return Array.isArray(json?.products) ? json.products : [];
  } finally {
    clearTimeout(t);
  }
}

const key = (p: OffProduct) => `${p.name.toLowerCase()}|${(p.brand ?? '').toLowerCase()}`;

export async function findAlternatives(p: OffProduct, current: HealthScore, max = 6): Promise<AlternativesResult> {
  const cached = cache.get(p.code);
  if (cached) return cached;

  // Du plus précis au plus général, sans les catégories fourre-tout.
  const levels = [...p.categories].reverse().filter((c) => !TOO_BROAD.has(c)).slice(0, 3);
  const minScore = Math.max(50, current.score + 15);
  const found = new Map<string, Alternative>();
  let usedCategory: string | null = null;
  let lastError: unknown = null;

  for (const cat of levels) {
    for (const gradeFilter of [true, false]) {
      let raw: any[] = [];
      try {
        raw = await search(cat, gradeFilter);
      } catch (e) {
        lastError = e;
        continue;
      }
      for (const r of raw) {
        const code = String(r?.code ?? '');
        if (!code || code === p.code) continue;
        const prod = parseOffProduct(code, r);
        if (prod.per100.kcal === undefined || prod.name.startsWith('Produit ')) continue;
        const sc = computeHealthScore(prod);
        if (sc.score < minScore || sc.partial) continue;
        const k = key(prod);
        if (key(p) === k) continue;
        const prev = found.get(k);
        if (!prev || prev.score.score < sc.score) found.set(k, { product: prod, score: sc });
      }
      if (found.size >= 3) break;
    }
    if (found.size > 0 && !usedCategory) usedCategory = cat;
    if (found.size >= 3) break;
  }

  if (found.size === 0 && lastError) throw lastError;
  const items = [...found.values()].sort((a, b) => b.score.score - a.score.score).slice(0, max);
  const result: AlternativesResult = {
    items,
    category: usedCategory ? usedCategory.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ') : null,
  };
  cache.set(p.code, result);
  return result;
}
