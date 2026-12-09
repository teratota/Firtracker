import { buildPhases, DEFAULT_CONFIG, phaseAt, totalSeconds } from '../src/intervals/intervals.ts';
const tab = buildPhases(DEFAULT_CONFIG);
if (totalSeconds(tab) !== 10 + 8 * 20 + 7 * 10) throw new Error('tabata ' + totalSeconds(tab));
const p = phaseAt(tab, 10 + 20 + 3)!;
if (tab[p.index].kind !== 'rest' || p.remaining !== 7) throw new Error('phaseAt');
if (phaseAt(tab, 1000) !== null) throw new Error('fin');
const circ = buildPhases({ ...DEFAULT_CONFIG, mode: 'circuit', rounds: 2, work: 40, rest: 15, roundRest: 60 });
// 4 exos × 2 tours × 40 + 3 repos × 2 × 15 + 1 repos de tour × 60 + préparation
if (totalSeconds(circ) !== 10 + 320 + 90 + 60) throw new Error('circuit ' + totalSeconds(circ));
if (totalSeconds(buildPhases({ ...DEFAULT_CONFIG, mode: 'emom', rounds: 10 })) !== 610) throw new Error('emom');
console.log('OK');
