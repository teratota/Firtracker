import { DEFAULT_PLATES, platesFor, platesLabel } from '../src/workouts/plates.ts';
const r = platesFor(82.5, DEFAULT_PLATES)!;
if (platesLabel(r.perSide) !== '25 + 5 + 1,25' || r.missing !== 0) throw new Error(JSON.stringify(r));
const r2 = platesFor(140, DEFAULT_PLATES)!;
if (platesLabel(r2.perSide) !== '2 × 25 + 10' ) throw new Error(platesLabel(r2.perSide));
const r3 = platesFor(61, DEFAULT_PLATES)!;
if (r3.missing !== 1) throw new Error('écart ' + r3.missing);
if (platesFor(20, DEFAULT_PLATES) !== null) throw new Error('barre seule');
console.log('OK');
