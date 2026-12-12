// Analyse de mouvement : vidéos synthétiques (vue de profil, personne tournée vers la droite).
import { analyzePoses, detectReps, formExerciseFor, liveValues } from '../src/form/analysis.ts';
import { LiveTracker, repSpeech } from '../src/form/live.ts';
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
  ['Squat bulgare', null], ['Soulevé de terre roumain', 'deadlift'], ['Pompes lestées', 'pushup'], ['Développé couché', 'bench'], ['Curl barre', 'curl'], ['Curl marteau', 'curl'], ['Leg curl', null], ['Développé militaire haltères', 'press'],
  ['Tractions', 'pullup'], ['Tirage vertical', null], ['Hip thrust', 'hipthrust'], ['Pont fessier', 'hipthrust'], ['Développé couché haltères', 'bench'],
];
for (const [n, id] of map) if (formExerciseFor(n) !== id) throw new Error(`correspondance ${n} → ${formExerciseFor(n)}`);

/* ---------- Développé couché : 2 répétitions, fessiers décollés à la 2e ---------- */
const easing = (local: number) => (local < 0.4 ? 0 : local < 1.9 ? (local - 0.4) / 1.5 : local < 2.1 ? 1 : local < 2.9 ? 1 - (local - 2.1) / 0.8 : 0);
function bench(local: number, bridge: boolean): Pose {
  const d = easing(local);
  const p: Pose = {
    nose: [80, 395], shoulder: [140, 400], elbow: [145, 315], wrist: [150, 230], hip: [300, 410],
    knee: [420, 370], ankle: [440, 495], heel: [430, 500], toe: [470, 500],
  };
  p.elbow = [lerp(145, 185, d), lerp(315, 430, d)];
  p.wrist = [lerp(150, 170, d), lerp(230, 340, d)];
  if (bridge) p.hip[1] -= 25 * d;
  return p;
}
const bp: InputFrame[] = [];
for (let i = 0; i < 70; i++) {
  const t = i / 10;
  const rep = Math.floor(t / 3.4);
  bp.push(frame(t * 1000, bench(t - rep * 3.4, rep === 1)));
}
const b = analyzePoses({ width: 640, height: 480, frames: bp }, 'bench', 175);
if (b.reps.length !== 2) throw new Error('reps couché ' + b.reps.length);
if (Math.abs(b.pxPerM - K) > 30) throw new Error('échelle couché ' + b.pxPerM);
const bAll = (r: number) => JSON.stringify(b.reps[r].checks.map((c) => [c.id, c.text, c.status]));
if (b.reps[0].score < 85) throw new Error('score couché 1 ' + b.reps[0].score + ' ' + bAll(0));
if (b.reps[1].checks.find((c) => c.id === 'hips')!.status === 'ok') throw new Error('fessiers couché ' + bAll(1));
if (b.reps[0].phases.map((p) => p.label).join(',') !== 'Descente,Poitrine,Poussée') throw new Error('phases couché');

/* ---------- Tractions : 3 répétitions, la 3e trop basse avec balancement ---------- */
function pullup(local: number, bad: boolean): Pose {
  // montée 0,3→1,1 s, haut 1,1→1,4 s, descente 1,4→2,8 s
  const d = local < 0.3 ? 0 : local < 1.1 ? (local - 0.3) / 0.8 : local < 1.4 ? 1 : local < 2.8 ? 1 - (local - 1.4) / 1.4 : 0;
  const rise = (bad ? 110 : 160) * d;
  const swing = bad ? 40 * Math.sin(local * 3) : 0;
  const p: Pose = {
    nose: [210, 230 - rise], shoulder: [200, 280 - rise], elbow: [200, 190], wrist: [200, 100], hip: [200 + swing, 440 - rise],
    knee: [200 + swing, 570 - rise], ankle: [200 + swing, 690 - rise], heel: [195 + swing, 695 - rise], toe: [215 + swing, 695 - rise],
  };
  p.elbow = [lerp(200, 235, d), lerp(190, 165 - rise + 120, d)];
  return p;
}
const pu: InputFrame[] = [];
for (let i = 0; i < 90; i++) {
  const t = i / 10;
  const rep = Math.floor(t / 3);
  pu.push(frame(t * 1000, pullup(t - rep * 3, rep === 2)));
}
const u = analyzePoses({ width: 480, height: 800, frames: pu }, 'pullup', 175);
const uAll = (r: number) => JSON.stringify(u.reps[r].checks.map((c) => [c.id, c.text, c.status]));
if (u.reps.length !== 3) throw new Error('reps tractions ' + u.reps.length);
if (u.reps[0].checks.find((c) => c.id === 'chin')!.status !== 'ok') throw new Error('menton 1 ' + uAll(0));
if (u.reps[0].score < 85) throw new Error('score tractions 1 ' + u.reps[0].score + ' ' + uAll(0));
if (u.reps[2].checks.find((c) => c.id === 'chin')!.status === 'ok') throw new Error('menton 3 ' + uAll(2));
if (u.reps[2].checks.find((c) => c.id === 'swing')!.status === 'ok') throw new Error('balancement 3 ' + uAll(2));
if (u.reps[0].phases.map((p) => p.label).join(',') !== 'Tirage,Haut,Descente') throw new Error('phases tractions');

/* ---------- Hip thrust : 2 répétitions, la 2e sans pause ni extension complète ---------- */
function hipThrust(local: number, bad: boolean): Pose {
  const holdEnd = bad ? 1.3 : 2.2;
  const d = local < 0.4 ? 0 : local < 1.2 ? (local - 0.4) / 0.8 : local < holdEnd ? 1 : local < holdEnd + 1 ? 1 - (local - holdEnd) : 0;
  const top = bad ? 345 : 305;
  return {
    nose: [60, 280], shoulder: [100, 300], elbow: [130, 340], wrist: [160, 360],
    hip: [lerp(240, 255, d), lerp(430, top, d)], knee: [lerp(380, 385, d), lerp(335, 320, d)],
    ankle: [390, 470], heel: [380, 475], toe: [420, 475],
  };
}
const ht: InputFrame[] = [];
for (let i = 0; i < 72; i++) {
  const t = i / 10;
  const rep = Math.floor(t / 3.6);
  ht.push(frame(t * 1000, hipThrust(t - rep * 3.6, rep === 1)));
}
const h = analyzePoses({ width: 640, height: 480, frames: ht }, 'hipthrust', 175);
const hAll = (r: number) => JSON.stringify(h.reps[r].checks.map((c) => [c.id, c.text, c.status]));
if (h.reps.length !== 2) throw new Error('reps hip thrust ' + h.reps.length);
if (h.reps[0].score < 85) throw new Error('score hip thrust 1 ' + h.reps[0].score + ' ' + hAll(0));
if (h.reps[1].checks.find((c) => c.id === 'lockout')!.status === 'ok') throw new Error('extension hip thrust 2 ' + hAll(1));
if (h.reps[1].checks.find((c) => c.id === 'pause')!.status === 'ok') throw new Error('pause hip thrust 2 ' + hAll(1));

/* ---------- Curl biceps : 2 répétitions, la 2e avec élan (coude qui avance, buste qui bascule) ---------- */
function curl(local: number, cheat: boolean): Pose {
  const d = local < 0.3 ? 0 : local < 1.1 ? (local - 0.3) / 0.8 : local < 1.4 ? 1 : local < (cheat ? 1.9 : 3.0) ? 1 - (local - 1.4) / (cheat ? 0.5 : 1.6) : 0;
  const p = standing();
  const back = cheat ? 30 * d : 0;
  p.shoulder[0] -= back;
  p.nose[0] -= back;
  const ex = p.shoulder[0] + 2 + (cheat ? 35 * d : 0);
  p.elbow = [ex, 240];
  const th = (140 * d * Math.PI) / 180;
  p.wrist = [ex + 80 * Math.sin(th), 240 + 80 * Math.cos(th)];
  return p;
}
const cu: InputFrame[] = [];
for (let i = 0; i < 70; i++) {
  const t = i / 10;
  const rep = Math.floor(t / 3.4);
  cu.push(frame(t * 1000, curl(t - rep * 3.4, rep === 1)));
}
const c = analyzePoses({ width: 480, height: 640, frames: cu }, 'curl', 175);
const cAll = (r: number) => JSON.stringify(c.reps[r].checks.map((x) => [x.id, x.text, x.status]));
if (c.reps.length !== 2) throw new Error('reps curl ' + c.reps.length);
if (c.reps[0].score < 85) throw new Error('score curl 1 ' + c.reps[0].score + ' ' + cAll(0));
for (const id of ['elbowFixed', 'swing', 'tempo']) if (c.reps[1].checks.find((x) => x.id === id)!.status === 'ok') throw new Error('curl 2 ' + id + ' ' + cAll(1));

/* ---------- Temps réel : les poses arrivent une à une ---------- */
const live2 = new LiveTracker('squat', 175);
const announced: number[] = [];
for (const f of sq) {
  live2.push(f.t, 480, 640, f.points);
  for (const r of live2.update(250)) announced.push(Math.round(f.t));
}
// la dernière répétition finit avec la vidéo : elle est comptée à la fin de la série
const fin = live2.finish();
if (!fin || fin.reps.length !== 2) throw new Error('temps réel final ' + fin?.reps.length);
if (announced.length < 1 || announced[0] > 3600) throw new Error('temps réel annonces ' + announced);
const liveP = new LiveTracker('pullup', 175);
let count = 0;
for (const f of [...pu, ...pu.slice(0, 5).map((x) => ({ ...x, t: x.t + 9000 }))]) {
  liveP.push(f.t, 480, 800, f.points);
  count += liveP.update(250).length;
}
if (count !== 3) throw new Error('temps réel tractions ' + count);
const speech = repSpeech(u.reps[2], 3);
if (!/^3, objectif atteint\. /.test(speech)) throw new Error('voix ' + speech);
if (repSpeech(u.reps[0], 3) !== '1') throw new Error('voix 1 ' + repSpeech(u.reps[0], 3));

console.log('OK', a.reps.map((r) => r.score), s.reps.map((r) => r.score), b.reps.map((r) => r.score), u.reps.map((r) => r.score), h.reps.map((r) => r.score), c.reps.map((r) => r.score));
