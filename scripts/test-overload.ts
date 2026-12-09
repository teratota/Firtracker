import { describe, overloadHint } from '../src/workouts/overload.ts';
const p = (sets: [number, number | null][]) => ({ date: '2026-12-01', sets: sets.map(([reps, weight_kg]) => ({ reps, weight_kg })) });
const cases: [string, ReturnType<typeof p>, 'barre' | 'petit' | 'corps'][] = [
  ['12x3 à 60 → +2,5 kg', p([[12, 60], [12, 60], [12, 60]]), 'barre'],
  ['10,9,8 à 60 → garde, 9 reps', p([[10, 60], [9, 60], [8, 60]]), 'barre'],
  ['échauffement ignoré', p([[10, 8], [12, 14], [12, 14], [12, 14]]), 'petit'],
  ['force 6x3 → +2,5', p([[6, 100], [6, 100], [6, 100]]), 'barre'],
  ['séance dure 5 reps', p([[8, 60], [5, 60]]), 'barre'],
  ['tractions 8', p([[8, null], [8, null], [7, null]]), 'corps'],
  ['pompes 20', p([[20, null], [22, null]]), 'corps'],
];
let fail = 0;
const expect = [62.5, 60, 15, 102.5, 60, null, null];
cases.forEach(([label, perf, kind], i) => {
  const h = overloadHint(perf, kind)!;
  const ok = h.next?.weight === expect[i];
  if (!ok) fail++;
  console.log(ok ? 'OK ' : 'KO ', label, '|', describe(perf.sets), '|', h.text, JSON.stringify(h.next));
});
if (fail) { console.error(`${fail} échec(s)`); process.exit(1); }
