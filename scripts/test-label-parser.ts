// Test de l'analyseur d'étiquette : node --experimental-strip-types scripts/test-label-parser.ts (Node ≥ 22)
import { readFileSync } from 'node:fs';
import { parseNutritionLabel } from '../src/nutrition/labelParser.ts';

const base = JSON.parse(readFileSync(new URL('./test-assets/etiquette-ocr.json', import.meta.url), 'utf8'));
const expected: Record<string, number> = { kcal: 85, lip: 0.3, ags: 0.2, gluc: 4.5, sucres: 2.9, prot: 16, sel: 1.3, calcium: 170 };
let failures = 0;
for (const deg of [0, -3, -1.5, 1.5, 3]) {
  const a = (deg * Math.PI) / 180;
  const words = base.map((w: { left: number; right: number; top: number; bottom: number }) => {
    const cx = (w.left + w.right) / 2;
    const dy = (cx - 800) * Math.tan(a);
    return { ...w, top: w.top + dy, bottom: w.bottom + dy };
  });
  const r = parseNutritionLabel(words, deg);
  for (const [k, v] of Object.entries(expected)) {
    const got = (r.per100 as Record<string, number>)[k];
    if (got !== v) {
      failures++;
      console.log(`${deg}° ${k}: ${got} ≠ ${v}`);
    }
  }
  if (r.portionG !== 25) failures++;
}
// Cas réel ML Kit : « g » lus comme « 9 » et en-tête « 100 g » illisible.
{
  const words = base.map((w: { text: string }) => ({
    ...w,
    text: w.text === '100' ? '1OO9' : w.text.replace(/^(<?\d+(?:,\d+)?)g$/, '$19'),
  }));
  const r = parseNutritionLabel(words, 0);
  for (const [k, v] of Object.entries(expected)) {
    const got = (r.per100 as Record<string, number>)[k];
    if (got !== v) {
      failures++;
      console.log(`g→9 ${k}: ${got} ≠ ${v}`);
    }
  }
  console.log('g→9 :', JSON.stringify(r.per100), r.warnings);
}
console.log(failures ? `ÉCHEC (${failures})` : 'OK');
process.exit(failures ? 1 : 0);
