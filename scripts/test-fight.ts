import { classify, P, RateMeter, StrikeDetector } from '../src/fight/strikes.ts';
import type { StrikeEvent } from '../src/fight/strikes.ts';

const fail = (m: string) => {
  throw new Error(m);
};

/**
 * Pose de garde de face (image en miroir, largeur d'épaules 100 px) : le bras gauche de la personne
 * est à gauche de l'écran. z < 0 = plus près de la caméra.
 */
type Pts = Record<number, [number, number, number]>;
const GUARD: Pts = {
  [P.nose]: [200, 140, -40],
  [P.lShoulder]: [150, 200, 0],
  [P.rShoulder]: [250, 200, 0],
  [P.lElbow]: [140, 260, -20],
  [P.rElbow]: [260, 260, -20],
  [P.lWrist]: [175, 150, -50],
  [P.rWrist]: [225, 150, -50],
  [P.lHip]: [165, 400, 0],
  [P.rHip]: [235, 400, 0],
};

function frame(over: Pts = {}, shift: [number, number] = [0, 0]): number[] {
  const out: number[] = [];
  for (let i = 0; i < 33; i++) {
    const p = over[i] ?? GUARD[i] ?? [200, 300, 0];
    out.push(p[0] + shift[0], p[1] + shift[1], p[2], 0.99);
  }
  return out;
}

const lerp = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);

/** Joue un mouvement du poignet `wrist` de `from` à `to` en `ms`, puis maintient 200 ms. 30 images/s. */
function play(det: StrikeDetector, t0: number, wrist: number, from: [number, number, number], to: [number, number, number], ms: number): { strikes: StrikeEvent[]; t: number } {
  const strikes: StrikeEvent[] = [];
  let t = t0;
  const step = 1000 / 30;
  for (let k = 0; k * step <= ms; k++) {
    const p = lerp(from, to, Math.min(1, (k * step) / ms)) as [number, number, number];
    strikes.push(...det.push(t, frame({ [wrist]: p })).strikes);
    t += step;
  }
  for (let k = 0; k < 6; k++) {
    strikes.push(...det.push(t, frame({ [wrist]: to })).strikes);
    t += step;
  }
  return { strikes, t };
}

function expectOne(name: string, strikes: StrikeEvent[], kind: string) {
  if (strikes.length !== 1) fail(`${name} : ${strikes.length} coups (${strikes.map((s) => s.kind).join(', ')})`);
  if (strikes[0].kind !== kind) fail(`${name} : ${strikes[0].kind} au lieu de ${kind}`);
}

// Rien quand on reste en garde.
{
  const det = new StrikeDetector();
  for (let t = 0; t < 2000; t += 33) {
    const r = det.push(t, frame());
    if (r.strikes.length) fail('coup en garde');
    if (t > 100 && r.defense !== 'garde') fail('garde non vue : ' + r.defense);
  }
}

// Jab (bras gauche du droitier vers la caméra), direct (bras droit).
{
  const det = new StrikeDetector('droitier');
  for (let t = 0; t < 300; t += 33) det.push(t, frame());
  const jab = play(det, 300, P.lWrist, [175, 150, -50], [190, 145, -230], 130);
  expectOne('jab', jab.strikes, 'jab');
  const dir = play(det, jab.t + 100, P.rWrist, [225, 150, -50], [210, 145, -240], 130);
  expectOne('direct', dir.strikes, 'direct');
  if (dir.strikes[0].arm !== 'R') fail('direct bras');
}

// Gaucher : le bras droit devient le bras avant.
{
  const det = new StrikeDetector('gaucher');
  for (let t = 0; t < 300; t += 33) det.push(t, frame());
  expectOne('jab gaucher', play(det, 300, P.rWrist, [225, 150, -50], [210, 145, -240], 130).strikes, 'jab');
}

// Crochet arrière : poignet droit qui part de l'extérieur et traverse vers l'axe du corps, à hauteur de tête.
{
  const det = new StrikeDetector('droitier');
  for (let t = 0; t < 300; t += 33) det.push(t, frame({ [P.rWrist]: [300, 160, -40] }));
  expectOne('crochet', play(det, 300, P.rWrist, [300, 160, -40], [200, 140, -60], 160).strikes, 'crochet-arriere');
}

// Uppercut avant : poignet gauche qui monte du ventre au menton.
{
  const det = new StrikeDetector('droitier');
  for (let t = 0; t < 300; t += 33) det.push(t, frame({ [P.lWrist]: [180, 290, -40] }));
  expectOne('uppercut', play(det, 300, P.lWrist, [180, 290, -40], [190, 160, -60], 160).strikes, 'uppercut-avant');
}

// Un geste lent (on remet sa garde) n'est pas un coup.
{
  const det = new StrikeDetector();
  for (let t = 0; t < 300; t += 33) det.push(t, frame());
  const slow = play(det, 300, P.lWrist, [175, 150, -50], [190, 145, -230], 1500);
  if (slow.strikes.length) fail('geste lent compté');
}

// Un petit geste rapide (trop court) n'est pas un coup.
{
  const det = new StrikeDetector();
  for (let t = 0; t < 300; t += 33) det.push(t, frame());
  if (play(det, 300, P.lWrist, [175, 150, -50], [180, 150, -80], 60).strikes.length) fail('petit geste compté');
}

// Indépendant de la distance : même jab, personne deux fois plus loin (tout divisé par 2).
{
  const det = new StrikeDetector();
  const half = (pts: number[]) => pts.map((v, i) => (i % 4 === 3 ? v : v / 2));
  let t = 0;
  for (; t < 300; t += 33) det.push(t, half(frame()));
  const got: StrikeEvent[] = [];
  for (let k = 0; k <= 4; k++, t += 33) got.push(...det.push(t, half(frame({ [P.lWrist]: lerp([175, 150, -50], [190, 145, -230], k / 4) as [number, number, number] }))).strikes);
  for (let k = 0; k < 6; k++, t += 33) got.push(...det.push(t, half(frame({ [P.lWrist]: [190, 145, -230] }))).strikes);
  expectOne('jab loin', got, 'jab');
}

// Défenses : esquives (décalage de la tête par rapport aux hanches) et baissé.
{
  const det = new StrikeDetector();
  for (let t = 0; t < 1000; t += 33) det.push(t, frame());
  const lean = (dx: number) => {
    const o: Pts = {};
    for (const i of [P.nose, P.lShoulder, P.rShoulder, P.lElbow, P.rElbow, P.lWrist, P.rWrist]) {
      const g = GUARD[i];
      o[i] = [g[0] + dx, g[1], g[2]];
    }
    return frame(o);
  };
  if (det.push(1100, lean(-60)).defense !== 'esquive-gauche') fail('esquive gauche');
  if (det.push(1200, lean(60)).defense !== 'esquive-droite') fail('esquive droite');
  const duck: Pts = {};
  for (const i of [P.nose, P.lShoulder, P.rShoulder, P.lElbow, P.rElbow, P.lWrist, P.rWrist]) {
    const g = GUARD[i];
    duck[i] = [g[0], g[1] + 70, g[2]];
  }
  if (det.push(1300, frame(duck)).defense !== 'baisse') fail('baissé');
  if (det.push(1400, frame({ [P.lWrist]: [160, 330, -10] })).defense !== 'garde-basse') fail('garde basse');
}

// Personne : rien, sans erreur.
{
  const det = new StrikeDetector();
  const r = det.push(0, []);
  if (r.defense !== 'absent' || r.strikes.length || r.arms.L.visible) fail('vide');
}

// Bras pour les gants : tendu vers la caméra → allonge élevée.
{
  const det = new StrikeDetector();
  const g = det.push(0, frame()).arms.L.ext;
  const out = det.push(33, frame({ [P.lWrist]: [190, 145, -230] })).arms.L.ext;
  if (!(out > g + 0.5)) fail(`allonge ${g} → ${out}`);
}

// Classement direct.
if (classify({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 1, y: 0 }, true, 1.2) !== 'jab') fail('classify jab');
if (classify({ x: 0, y: 0, z: 0 }, { x: 0.1, y: 0, z: -0.1 }, { x: 1, y: 0 }, true, 1.2) !== null) fail('classify court');

// Cadence.
{
  const m = new RateMeter(1000);
  for (let t = 0; t <= 1000; t += 33.33) m.tick(t);
  if (Math.abs(m.rate() - 30) > 1) fail('cadence ' + m.rate());
}

console.log('test-fight OK');
