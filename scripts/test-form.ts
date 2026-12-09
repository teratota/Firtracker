// Analyse de mouvement : vidéos synthétiques (vue de profil, personne tournée vers la droite).
import { analyzePoses, detectReps, formExerciseFor, liveValues } from '../src/form/analysis.ts';
import type { InputFrame, Joint } from '../src/form/analysis.ts';

const IDX: Record<Joint, [number, number]> = {
  nose: [0, 0], shoulder: [11, 12], elbow: [13, 14], wrist: [15, 16], hip: [23, 24],
  knee: [25, 26], ankle: [27, 28], heel: [29, 30], toe: [31, 32],
};
type Pose = Record<Joint, [number, number]>;
const K = 300; // px par mètre pour 1,75 m
const lerp = (a: number, b: number, u: number) => a + (b - a) * Math.max(0, Math.min(1, u));

function frame(t: number, p: Pose): InputFrame {
  const pts = new Array(33 * 4).fill(0).map((_, i) => (i % 4 === 3 ? 0.95 : 0));
  for (const j of Object.keys(IDX) as Joint[]) {
    for (const k of IDX[j]) {
      pts[k * 4] = p[j][0];
      pts[k * 4 + 1] = p[j][1];
    }
  }
  return { t, uri: `file:///f${t}.jpg`, points: pts };
}

function standing(): Pose {
  return {
    nose: [205, 98], shoulder: [198, 150], elbow: [218, 195], wrist: [213, 140], hip: [200, 310],
    knee: [205, 440], ankle: [200, 560], heel: [185, 565], toe: [225, 565],
  };
}

/* ---------- Push press : 3 répétitions, la 3e cambrée et descendue trop vite ---------- */
function pushPress(local: number, bad: boolean): Pose {
  const p = standing();
  // flexion 0,5→0,8 s, remontée 0,8→0,95 s
  const d = local < 0.5 ? 0 : local < 0.8 ? (local - 0.5) / 0.3 : local < 0.95 ? 1 - (local - 0.8) / 0.15 : 0;
  const lowerEnd = bad ? 2.0 : 2.8;
  const h = local < 0.85 ? 0 : local < 1.25 ? (local - 0.85) / 0.4 : local < 1.6 ? 1 : local < lowerEnd ? 1 - (local - 1.6) / (lowerEnd - 1.6) : 0;
  const dy = 0.1 * K * d;
  for (const j of ['nose', 'shoulder', 'elbow', 'wrist', 'hip'] as Joint[]) p[j][1] += dy;
  p.knee[0] += 28 * d;
  const back = bad ? 30 * Math.min(1, Math.max(0, (h - 0.5) * 2)) : 0;
  p.shoulder[0] -= back;
  p.nose[0] -= back;
  const sx = p.shoulder[0];
  const sy = p.shoulder[1];
  p.elbow = [lerp(sx + 20, 207 - back * 0.4, h), lerp(sy + 45, sy - 85, h)];
  p.wrist = [lerp(sx + 15, 205, h), lerp(sy - 10, sy - 165, h)];
  return p;
}

const pp: InputFrame[] = [];
for (let i = 0; i < 96; i++) {
  const t = i / 10;
  const rep = Math.floor(t / 3.2);
  pp.push(frame(t * 1000, pushPress(t - rep * 3.2, rep === 2)));
}
// une image sans personne détectée au milieu : doit être comblée
pp[40] = { ...pp[40], points: [] };

const a = analyzePoses({ width: 480, height: 640, frames: pp }, 'press', 175);
if (a.facing !== 1) throw new Error('sens ' + a.facing);
if (Math.abs(a.pxPerM - K) > 25) throw new Error('échelle ' + a.pxPerM);
if (a.reps.length !== 3) throw new Error('reps press ' + a.reps.length + ' ' + JSON.stringify(a.reps.map((r) => [r.start, r.end])));
const [p1, , p3] = a.reps;
if (!p1.phases.some((p) => p.key === 'dip')) throw new Error('flexion non détectée');
if (p1.phases.map((p) => p.label).join(',') !== 'Flexion,Poussée,Verrouillage,Descente') throw new Error('phases ' + p1.phases.map((p) => p.label));
const depth = p1.checks.find((c) => c.id === 'dipDepth')!;
if (depth.status !== 'ok') throw new Error('profondeur ' + depth.value);
const lock = p1.checks.find((c) => c.id === 'lockout')!;
if (lock.status !== 'ok') throw new Error('verrouillage ' + lock.value);
if (p1.peakSpeed < 0.8 || p1.peakSpeed > 2.5) throw new Error('vitesse ' + p1.peakSpeed);
if (p1.eccTime < 1) throw new Error('descente ' + p1.eccTime);
if (p1.score < 85) throw new Error('score 1 ' + p1.score + ' ' + JSON.stringify(p1.checks.map((c) => [c.id, c.text, c.status])));
const lean = p3.checks.find((c) => c.id === 'leanBack')!;
const tempo = p3.checks.find((c) => c.id === 'tempo')!;
if (lean.status === 'ok' || tempo.status === 'ok') throw new Error('défauts rep 3 ' + lean.text + ' ' + tempo.text);
if (p3.score >= p1.score - 10) throw new Error('score 3 ' + p3.score);
if (p3.cue.status === 'ok') throw new Error('conseil rep 3');
if (p3.speedLoss === null) throw new Error('perte de vitesse');
const live = liveValues(a, p1.peak, p1.start);
if (live[0].n !== 1 || !/°$/.test(live[0].value)) throw new Error('direct ' + JSON.stringify(live[0]));
if (!a.frames[40].sk.knee || a.frames[40].detected) throw new Error('trou');

/* ---------- Squat : 2 répétitions, la 2e trop haute ---------- */
function squat(local: number, shallow: boolean): Pose {
  const p = standing();
  p.elbow = [190, 175];
  p.wrist = [200, 150];
  const d = local < 0.4 ? 0 : local < 1.9 ? (local - 0.4) / 1.5 : local < 2.1 ? 1 : local < 3.0 ? 1 - (local - 2.1) / 0.9 : 0;
  const depthM = shallow ? 0.32 : 0.54;
  const dy = depthM * K * d;
  p.hip = [200 - 80 * d, 310 + dy];
  p.knee = [205 + 45 * d, 440 + 15 * d];
  for (const j of ['nose', 'shoulder', 'elbow', 'wrist'] as Joint[]) {
    p[j][1] += dy * 0.95;
    p[j][0] += 5 * d;
  }
  return p;
}
const sq: InputFrame[] = [];
for (let i = 0; i < 70; i++) {
  const t = i / 10;
  const rep = Math.floor(t / 3.4);
  sq.push(frame(t * 1000, squat(t - rep * 3.4, rep === 1)));
}
const s = analyzePoses({ width: 480, height: 640, frames: sq }, 'squat', 175);
if (s.reps.length !== 2) throw new Error('reps squat ' + s.reps.length);
const d1 = s.reps[0].checks.find((c) => c.id === 'depth')!;
const d2 = s.reps[1].checks.find((c) => c.id === 'depth')!;
if (d1.status !== 'ok' || d2.status === 'ok') throw new Error(`profondeur squat ${d1.text} / ${d2.text}`);
if (s.reps[0].phases[0].label !== 'Descente') throw new Error('phases squat');
if (!(s.reps[0].eccTime >= 1.2)) throw new Error('descente squat ' + s.reps[0].eccTime);

/* ---------- Divers ---------- */
if (detectReps([0, 0, 0.01, 0, 0.02], 'low', 0.2).length !== 0) throw new Error('bruit');
let threw = false;
try {
  analyzePoses({ width: 1, height: 1, frames: sq.map((f) => ({ ...f, points: [] })) }, 'squat', null);
} catch {
  threw = true;
}
if (!threw) throw new Error('personne absente');

const map: [string, string | null][] = [
  ['Développé militaire', 'press'], ['Développé épaules haltères', 'press'], ['Squats', 'squat'], ['Squat goblet', 'squat'],
  ['Squat bulgare', null], ['Soulevé de terre roumain', 'deadlift'], ['Pompes lestées', 'pushup'], ['Développé couché', null], ['Curl barre', null],
];
for (const [n, id] of map) if (formExerciseFor(n) !== id) throw new Error(`correspondance ${n} → ${formExerciseFor(n)}`);

console.log('OK', a.reps.map((r) => r.score), s.reps.map((r) => r.score));
