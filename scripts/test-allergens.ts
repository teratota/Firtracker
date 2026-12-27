import assert from 'node:assert/strict';
import { allergenInfo } from '../src/nutrition/allergens.ts';
import { FIELDS, parseOffProduct } from '../src/nutrition/openFoodFacts.ts';

const info = (allergens_tags?: string[], traces_tags?: string[]) =>
  allergenInfo(parseOffProduct('1', { product_name: 'Test', allergens_tags, traces_tags }));

assert.ok(FIELDS.split(',').includes('traces_tags'));

// Cruesly mélange de noix (3168930010265) : étiquette libre en français + traces.
assert.deepEqual(info(['en:gluten', 'en:nuts', 'fr:avoine'], ['en:milk', 'en:sesame-seeds']), {
  contains: ['🌾 Gluten', '🌰 Fruits à coque', 'Avoine'],
  traces: ['🥛 Lait', 'Graines de sésame'],
  status: 'listed',
});
// Prince (7622210449283) : l'œuf est à la fois allergène et trace, on ne le montre qu'une fois.
assert.deepEqual(info(['en:eggs', 'en:milk'], ['en:eggs']).traces, []);
// Traces seules.
assert.equal(info([], ['en:peanuts']).status, 'listed');
// « Aucun » déclaré ≠ fiche vide.
assert.equal(info(['en:none'], ['en:none']).status, 'none');
assert.equal(info([], []).status, 'unknown');
assert.equal(info().status, 'unknown');
// Ancienne fiche en cache, sans le champ traces.
assert.deepEqual(allergenInfo({ allergens: ['milk'] }), { contains: ['🥛 Lait'], traces: [], status: 'listed' });

console.log('OK : allergènes');
