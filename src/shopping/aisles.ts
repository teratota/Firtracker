import { normalize, searchFoods } from '../nutrition/foods';

/** Rayons de la liste de courses, dans l'ordre d'un parcours en magasin. */
export const AISLES = [
  'Fruits et légumes',
  'Boulangerie',
  'Viandes et poissons',
  'Crèmerie',
  'Traiteur',
  'Épicerie salée',
  'Épicerie sucrée',
  'Surgelés',
  'Boissons',
  'Hygiène et maison',
  'Autres',
] as const;

export type Aisle = (typeof AISLES)[number];

/** Sous-groupes Ciqual → rayon. */
const GROUP_AISLE: Record<string, Aisle> = {
  légumes: 'Fruits et légumes',
  'pommes de terre et autres tubercules': 'Fruits et légumes',
  fruits: 'Fruits et légumes',
  herbes: 'Fruits et légumes',
  'salades composées et crudités': 'Traiteur',
  soupes: 'Traiteur',
  'plats composés': 'Traiteur',
  'pizzas, tartes et crêpes salées': 'Traiteur',
  sandwichs: 'Traiteur',
  'feuilletées et autres entrées': 'Traiteur',
  'charcuteries et alternatives végétales': 'Viandes et poissons',
  'viandes cuites': 'Viandes et poissons',
  'viandes crues': 'Viandes et poissons',
  'autres produits à base de viande': 'Viandes et poissons',
  'poissons cuits': 'Viandes et poissons',
  'poissons crus': 'Viandes et poissons',
  'mollusques et crustacés cuits': 'Viandes et poissons',
  'mollusques et crustacés crus': 'Viandes et poissons',
  'produits à base de poissons et produits de la mer': 'Viandes et poissons',
  oeufs: 'Crèmerie',
  laits: 'Crèmerie',
  'produits laitiers frais et alternatives végétales': 'Crèmerie',
  'fromages et alternatives végétales': 'Crèmerie',
  'crèmes et spécialités à base de crème': 'Crèmerie',
  beurres: 'Crèmerie',
  margarines: 'Crèmerie',
  'pains et assimilés': 'Boulangerie',
  viennoiseries: 'Boulangerie',
  'gâteaux et pâtisseries': 'Boulangerie',
  légumineuses: 'Épicerie salée',
  'fruits à coque et graines oléagineuses': 'Épicerie salée',
  'pâtes, riz et céréales': 'Épicerie salée',
  'biscuits apéritifs': 'Épicerie salée',
  farines: 'Épicerie salée',
  'pâtes à tarte': 'Crèmerie',
  'huiles et graisses végétales': 'Épicerie salée',
  sauces: 'Épicerie salée',
  condiments: 'Épicerie salée',
  'aides culinaires': 'Épicerie salée',
  sels: 'Épicerie salée',
  épices: 'Épicerie salée',
  algues: 'Épicerie salée',
  'ingrédients pour végétariens': 'Épicerie salée',
  'tartinables végétariens': 'Épicerie salée',
  'sucres, miels et assimilés': 'Épicerie sucrée',
  'chocolats et produits à base de chocolat': 'Épicerie sucrée',
  'confiseries non chocolatées': 'Épicerie sucrée',
  'confitures et assimilés': 'Épicerie sucrée',
  'biscuits sucrés': 'Épicerie sucrée',
  'céréales de petit-déjeuner': 'Épicerie sucrée',
  'barres céréalières': 'Épicerie sucrée',
  glaces: 'Surgelés',
  sorbets: 'Surgelés',
  'desserts glacés': 'Surgelés',
  eaux: 'Boissons',
  'boissons sans alcool': 'Boissons',
  'boisson alcoolisées': 'Boissons',
};

/**
 * Mots-clés prioritaires (produits non alimentaires ou ambigus), testés sur des MOTS ENTIERS :
 * « boeuf » ne doit pas être pris pour « oeuf », ni « ravin » pour « vin ».
 */
const KEYWORDS: [RegExp, Aisle][] = [
  [/\b(surgele|surgelee|surgeles|surgelees|congele|congelee|glaces?)\b/, 'Surgelés'],
  [
    /\b(papier|essuie|savon|shampo\w*|dentifrice|lessive|vaisselle|eponges?|poubelle|rasoirs?|deodorant|douche|mouchoirs?|coton|nettoyant|javel)\b/,
    'Hygiène et maison',
  ],
  [/\b(whey|creatine|complements?)\b/, 'Épicerie salée'],
  [/\b(eaux?|jus|sodas?|bieres?|vins?|cafes?|the|boissons?)\b/, 'Boissons'],
  [/\b(yaourts?|skyr|fromages?|lait|creme|beurre|oeufs?)\b/, 'Crèmerie'],
  [/\b(pains?|baguettes?|brioches?|croissants?)\b/, 'Boulangerie'],
];

/** Rayon probable d'un article (mots-clés, puis aliment Ciqual le plus proche). */
export function aisleFor(name: string): Aisle {
  const n = normalize(name);
  if (!n) return 'Autres';
  for (const [rx, aisle] of KEYWORDS) if (rx.test(n)) return aisle;
  const food = searchFoods(name, 1)[0];
  if (food && GROUP_AISLE[food.group]) return GROUP_AISLE[food.group];
  return 'Autres';
}

/** Nom court d'un aliment Ciqual (« Poulet, filet, sans peau, cru » → « Poulet, filet »). */
export function shortFoodName(name: string): string {
  const parts = name.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) return name.trim();
  const second = parts[1];
  // Garde la précision si elle est courte et utile (« Riz basmati » vs « cuit »).
  if (second.length <= 14 && !/^(cru|cuit|cuite|cuits|cuites|nature|frais|fraîche|préemballé|moyen)/i.test(second)) {
    return `${parts[0]}, ${second}`;
  }
  return parts[0];
}
