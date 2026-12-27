import type { OffProduct } from './openFoodFacts';

/** Les 14 allergènes à déclaration obligatoire en Europe, puis les autres étiquettes d'Open Food Facts. */
const NAMES: Record<string, string> = {
  gluten: '🌾 Gluten',
  crustaceans: '🦐 Crustacés',
  eggs: '🥚 Œufs',
  fish: '🐟 Poisson',
  peanuts: '🥜 Arachides',
  soybeans: '🫘 Soja',
  milk: '🥛 Lait',
  nuts: '🌰 Fruits à coque',
  celery: '🥬 Céleri',
  mustard: '🌭 Moutarde',
  'sesame-seeds': 'Graines de sésame',
  'sulphur-dioxide-and-sulphites': '🍷 Sulfites',
  lupin: 'Lupin',
  molluscs: '🐚 Mollusques',
  apple: 'Pomme',
  banana: 'Banane',
  beef: 'Bœuf',
  chicken: 'Poulet',
  gelatin: 'Gélatine',
  kiwi: 'Kiwi',
  matsutake: 'Matsutake',
  orange: 'Orange',
  peach: 'Pêche',
  pork: 'Porc',
  'red-caviar': 'Œufs de saumon',
  yamaimo: 'Igname',
};

/** Nom français d'une étiquette ; les saisies libres (« fr:avoine ») sont affichées telles quelles. */
export function allergenName(tag: string): string {
  const id = tag.replace(/^[a-z]{2}:/, '');
  if (Object.hasOwn(NAMES, id)) return NAMES[id];
  const text = id.replace(/-/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export interface AllergenInfo {
  contains: string[];
  traces: string[];
  /**
   * `listed` : au moins un allergène ou une trace ; `none` : la fiche indique explicitement « aucun » ;
   * `unknown` : rien de renseigné, ce qui ne veut PAS dire que le produit est sans allergène.
   */
  status: 'listed' | 'none' | 'unknown';
}

export function allergenInfo(p: Pick<OffProduct, 'allergens' | 'traces'>): AllergenInfo {
  // Les fiches enregistrées avant l'ajout des traces n'ont pas ce champ.
  const names = (tags: string[] | undefined) => [
    ...new Set((tags ?? []).filter((t) => t && t !== 'none').map(allergenName)),
  ];
  const contains = names(p.allergens);
  const traces = names(p.traces).filter((n) => !contains.includes(n));
  const status = contains.length || traces.length ? 'listed' : p.allergens?.includes('none') ? 'none' : 'unknown';
  return { contains, traces, status };
}
