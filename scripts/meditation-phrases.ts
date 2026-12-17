/**
 * Liste toutes les phrases que le mode détente peut prononcer (toutes séances, toutes durées),
 * pour générer les pistes audio : node --experimental-strip-types --import ./scripts/ts-resolve.mjs scripts/meditation-phrases.ts
 */
import { allPhrases } from '../src/meditation/meditation.ts';

console.log(JSON.stringify(allPhrases(), null, 1));
