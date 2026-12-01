/**
 * Mini-glossaire anglais → français pour transformer les noms de plats reconnus par le modèle
 * (labels en anglais) en mots-clés de recherche dans la table Ciqual.
 */
export const EN_FR: Record<string, string> = {
  // viandes & poissons
  chicken: 'poulet', beef: 'boeuf', steak: 'steak', pork: 'porc', ham: 'jambon', bacon: 'lardon',
  lamb: 'agneau', veal: 'veau', duck: 'canard', turkey: 'dinde', sausage: 'saucisse', meatball: 'boulette',
  meatballs: 'boulette', meat: 'viande', fish: 'poisson', salmon: 'saumon', tuna: 'thon', cod: 'cabillaud',
  shrimp: 'crevette', prawn: 'crevette', prawns: 'crevette', crab: 'crabe', lobster: 'homard', mussels: 'moule',
  mussel: 'moule', oyster: 'huitre', oysters: 'huitre', squid: 'calmar', calamari: 'calmar', octopus: 'poulpe',
  sardine: 'sardine', anchovy: 'anchois', trout: 'truite', mackerel: 'maquereau', scallop: 'saint jacques',
  scallops: 'saint jacques', egg: 'oeuf', eggs: 'oeuf', omelette: 'omelette', omelet: 'omelette',
  liver: 'foie', rabbit: 'lapin', kebab: 'kebab', burger: 'hamburger', hamburger: 'hamburger',
  cheeseburger: 'cheeseburger', hotdog: 'hot dog', wings: 'aile', ribs: 'travers', chop: 'cotelette',
  // féculents
  rice: 'riz', pasta: 'pates', spaghetti: 'spaghetti', noodles: 'nouilles', noodle: 'nouilles',
  lasagna: 'lasagne', lasagne: 'lasagne', ravioli: 'ravioli', gnocchi: 'gnocchi', macaroni: 'macaroni',
  bread: 'pain', toast: 'pain grille', baguette: 'baguette', bun: 'petit pain', bagel: 'bagel',
  sandwich: 'sandwich', wrap: 'wrap', tortilla: 'tortilla', taco: 'taco', tacos: 'taco', burrito: 'burrito',
  pizza: 'pizza', potato: 'pomme de terre', potatoes: 'pomme de terre', fries: 'frites', chips: 'chips',
  mashed: 'puree', couscous: 'couscous', quinoa: 'quinoa', polenta: 'polenta', risotto: 'risotto',
  paella: 'paella', dumpling: 'ravioli', dumplings: 'ravioli', sushi: 'sushi', crepe: 'crepe',
  crepes: 'crepe', pancake: 'pancake', pancakes: 'pancake', waffle: 'gaufre', waffles: 'gaufre',
  cereal: 'cereales', oatmeal: 'flocons d avoine', porridge: 'porridge', granola: 'muesli', muesli: 'muesli',
  quiche: 'quiche', pie: 'tarte', tart: 'tarte', croissant: 'croissant', brioche: 'brioche',
  // légumes & légumineuses
  salad: 'salade', soup: 'soupe', vegetable: 'legume', vegetables: 'legume', tomato: 'tomate',
  tomatoes: 'tomate', carrot: 'carotte', carrots: 'carotte', broccoli: 'brocoli', spinach: 'epinard',
  zucchini: 'courgette', eggplant: 'aubergine', aubergine: 'aubergine', pepper: 'poivron', peppers: 'poivron',
  mushroom: 'champignon', mushrooms: 'champignon', onion: 'oignon', onions: 'oignon', garlic: 'ail',
  cabbage: 'chou', cauliflower: 'chou fleur', lettuce: 'laitue', cucumber: 'concombre', corn: 'mais',
  peas: 'petits pois', bean: 'haricot', beans: 'haricot', lentil: 'lentille', lentils: 'lentille',
  chickpea: 'pois chiche', chickpeas: 'pois chiche', hummus: 'houmous', tofu: 'tofu', avocado: 'avocat',
  guacamole: 'guacamole', ratatouille: 'ratatouille', asparagus: 'asperge', pumpkin: 'potiron',
  squash: 'courge', leek: 'poireau', beet: 'betterave', olive: 'olive', olives: 'olive',
  // fruits
  apple: 'pomme', banana: 'banane', orange: 'orange', strawberry: 'fraise', strawberries: 'fraise',
  raspberry: 'framboise', blueberry: 'myrtille', blueberries: 'myrtille', cherry: 'cerise', grape: 'raisin',
  grapes: 'raisin', pear: 'poire', peach: 'peche', apricot: 'abricot', pineapple: 'ananas', mango: 'mangue',
  melon: 'melon', watermelon: 'pasteque', kiwi: 'kiwi', lemon: 'citron', coconut: 'noix de coco',
  fruit: 'fruit', plum: 'prune', fig: 'figue',
  // produits laitiers
  cheese: 'fromage', yogurt: 'yaourt', yoghurt: 'yaourt', milk: 'lait', cream: 'creme', butter: 'beurre',
  mozzarella: 'mozzarella', parmesan: 'parmesan', feta: 'feta', camembert: 'camembert', brie: 'brie',
  // desserts & sucré
  cake: 'gateau', cheesecake: 'cheesecake', chocolate: 'chocolat', cookie: 'cookie', cookies: 'cookie',
  biscuit: 'biscuit', brownie: 'brownie', muffin: 'muffin', donut: 'beignet', doughnut: 'beignet',
  ice: 'glace', icecream: 'glace', sorbet: 'sorbet', pudding: 'flan', custard: 'creme dessert',
  tiramisu: 'tiramisu', macaron: 'macaron', eclair: 'eclair', mousse: 'mousse', candy: 'bonbon',
  honey: 'miel', jam: 'confiture', caramel: 'caramel', apple_pie: 'tarte aux pommes',
  // divers
  curry: 'curry', stew: 'ragout', roast: 'roti', grilled: 'grille', fried: 'frit', baked: 'cuit au four',
  sauce: 'sauce', nuts: 'noix', almond: 'amande', almonds: 'amande', peanut: 'cacahuete', walnut: 'noix',
  coffee: 'cafe', tea: 'the', juice: 'jus', smoothie: 'smoothie', beer: 'biere', wine: 'vin',
  chili: 'chili', falafel: 'falafel', gratin: 'gratin', fondue: 'fondue', raclette: 'raclette',
  tartiflette: 'tartiflette', cassoulet: 'cassoulet', choucroute: 'choucroute', hachis: 'hachis parmentier',
  bolognese: 'bolognaise', carbonara: 'carbonara', pesto: 'pesto', nuggets: 'nuggets', poke: 'poke',
};

const STOP = new Set(['with', 'and', 'de', 'la', 'le', 'the', 'of', 'in', 'a', 'au', 'aux', 'style', 'en']);

/** Mots-clés français pour un nom de plat anglais (les mots inconnus sont gardés tels quels). */
export function frenchKeywords(label: string): string[] {
  const words = label
    .toLowerCase()
    .replace(/[^a-zà-ÿ\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w && !STOP.has(w));
  const out: string[] = [];
  for (const w of words) {
    const fr = EN_FR[w];
    out.push(fr ?? w);
  }
  return [...new Set(out)];
}
