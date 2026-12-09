import { rankings, totalPoints } from '../src/profiles/challengeMath.ts';
const v = (workouts: number, minutes: number, steps: number, water = 0, logged = 0) => ({ workouts, minutes, steps, water, logged });
const scores = [
  { id: 'main', name: 'Thomas', emoji: '🙂', values: v(4, 200, 60000, 3, 5) },
  { id: 'p1', name: 'Léa', emoji: '👧', values: v(5, 150, 0, 5, 2) },
  { id: 'p2', name: 'Max', emoji: '👦', values: v(4, 90, 0, 0, 0) },
];
const r = rankings(scores);
if (r.some((x) => x.metric.key === 'steps')) throw new Error('pas : un seul profil');
const w = r.find((x) => x.metric.key === 'workouts')!;
if (w.rows[0].id !== 'p1' || w.rows[1].rank !== 2 || w.rows[2].rank !== 2) throw new Error('égalité');
const pts = totalPoints(r);
// séances : Léa 3, Thomas 2, Max 2 ; minutes : Thomas 3, Léa 2, Max 1 ; eau : Léa 3, Thomas 2 ; repas : Thomas 3, Léa 2
if (pts.main !== 10 || pts.p1 !== 10 || pts.p2 !== 3) throw new Error(JSON.stringify(pts));
console.log('OK', pts);
