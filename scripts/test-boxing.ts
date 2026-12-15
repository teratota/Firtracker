import { buildPlan, comboSpeech, currentCall, DEFAULT_BOXING, segmentAt, speakSeconds, STRIKES } from '../src/boxing/boxing.ts';
import type { BoxingConfig, Level } from '../src/boxing/boxing.ts';
import { GuardTracker } from '../src/boxing/guard.ts';
import { parseVoiceCommand } from '../src/form/voice.ts';

const fail = (m: string) => {
  throw new Error(m);
};

// Durée totale : préparation + rounds + repos entre rounds.
const p = buildPlan(DEFAULT_BOXING, 7);
if (p.total !== 10 + 5 * 120 + 4 * 60) fail('total ' + p.total);
if (p.segments.length !== 1 + 5 + 4) fail('segments');

// Reproductible avec la même graine, différent avec une autre.
if (JSON.stringify(buildPlan(DEFAULT_BOXING, 7)) !== JSON.stringify(p)) fail('graine');
if (JSON.stringify(buildPlan(DEFAULT_BOXING, 8).calls) === JSON.stringify(p.calls)) fail('graine 2');

for (const level of ['debutant', 'intermediaire', 'avance'] as Level[]) {
  for (const kicks of [false, true]) {
    for (const defense of [false, true]) {
      for (const style of ['noms', 'numeros', 'simple'] as const) {
        const c: BoxingConfig = { ...DEFAULT_BOXING, level, kicks, defense, style, rounds: 6, roundSec: 180 };
        for (let seed = 1; seed <= 20; seed++) {
          const plan = buildPlan(c, seed);
          const combos = plan.calls.filter((x) => x.kind === 'combo');
          // Assez de consignes : au moins une toutes les ~10 s.
          if (combos.length < (c.rounds * c.roundSec) / 10) fail(`${level} peu de consignes ${combos.length}`);
          for (const x of combos) {
            const seg = plan.segments[segmentAt(plan, x.t)!.index];
            if (seg.kind !== 'round') fail(`${level} consigne hors round à ${x.t}`);
            // Pas de consigne dans les 10 dernières secondes (réservées au « à fond »).
            if (x.t + speakSeconds(x.say) > seg.start + seg.seconds - 10 + 0.6) fail(`${level} consigne dans les 10 dernières s à ${x.t}`);
            if (!defense && x.combo!.some((s) => STRIKES[s].defense)) fail('défense non demandée');
            if (!kicks && x.combo!.some((s) => STRIKES[s].kick)) fail('pied non demandé');
            if (level === 'debutant' && x.combo!.length > 4) fail('combo trop long pour débutant');
          }
          // Deux annonces ne se chevauchent pas (sauf le 3-2-1).
          const spoken = plan.calls.filter((x) => x.kind !== 'countdown');
          for (let i = 1; i < spoken.length; i++) {
            const a = spoken[i - 1];
            const b = spoken[i];
            if (b.t < a.t) fail('ordre');
            if (a.kind !== 'end' && b.t - a.t < speakSeconds(a.say) - 0.05 && a.kind !== 'burst' && a.kind !== 'last10')
              fail(`${level} chevauchement ${a.say} @${a.t} / ${b.say} @${b.t}`);
          }
          // Rafales : 0 au niveau débutant, 1 ou 2 par round au-delà.
          const bursts = plan.calls.filter((x) => x.kind === 'burst').length;
          const expected = level === 'debutant' ? 0 : level === 'intermediaire' ? c.rounds : 2 * c.rounds;
          if (bursts !== expected) fail(`${level} rafales ${bursts}/${expected}`);
          // Rien de ce que dit l'appli ne doit déclencher une commande vocale (go, pause, stop…).
          for (const x of plan.calls) if (parseVoiceCommand(x.say)) fail(`commande vocale dans « ${x.say} »`);
        }
      }
    }
  }
}

if (comboSpeech(['jab', 'direct', 'crochetAv'], 'numeros') !== '1, 2, 3') fail('numéros');
if (comboSpeech(['jab', 'esquive', 'direct'], 'numeros') !== '1, esquive, 2') fail('numéros défense');
if (comboSpeech(['jab', 'direct', 'crochetAv', 'crochetAr'], 'simple') !== 'coup de poing gauche, coup de poing droit, crochet gauche, crochet droit') fail('termes débutant droitier');
if (comboSpeech(['jab', 'direct', 'crochetAv'], 'simple', 'gaucher') !== 'coup de poing droit, coup de poing gauche, crochet droit') fail('termes débutant gaucher');
// En termes débutant, aucun jargon de club n'est prononcé.
for (let seed = 1; seed <= 10; seed++)
  for (const stance of ['droitier', 'gaucher'] as const) for (const x of buildPlan({ ...DEFAULT_BOXING, style: 'simple', stance, level: 'avance', kicks: true }, seed).calls)
    if (/\b(jab|direct|directs|teep|low kick|middle|avant|arrière)\b/i.test(x.say)) fail(`jargon en termes débutant : « ${x.say} »`);

// Consigne affichée : disparaît au repos.
const rest = p.segments.find((s) => s.kind === 'rest')!;
if (currentCall(p, rest.start + 5) !== null) fail('consigne au repos');
const r1 = p.segments[1];
if (currentCall(p, r1.start + 20)?.kind !== 'combo') fail('consigne en round');

// --- Garde ---
// Pose synthétique : épaules à y=200 (écart 100 px), hanches à y=350, mains au menton ou basses.
function pose(lwY: number, rwY: number, lwX = 160, rwX = 240): number[] {
  const pts = new Array(33 * 4).fill(0);
  const set = (i: number, x: number, y: number, v = 0.95) => {
    pts[i * 4] = x;
    pts[i * 4 + 1] = y;
    pts[i * 4 + 3] = v;
  };
  set(0, 200, 130);
  set(11, 150, 200);
  set(12, 250, 200);
  set(23, 160, 350);
  set(24, 240, 350);
  set(15, lwX, lwY);
  set(16, rwX, rwY);
  return pts;
}
const g = new GuardTracker();
let reminds = 0;
// 3 s garde haute (15 im/s), puis 3 s main gauche basse.
for (let i = 0; i < 45; i++) if (g.push(i * 66, pose(170, 170)).remind) reminds++;
if (reminds) fail('rappel garde haute');
for (let i = 45; i < 90; i++) if (g.push(i * 66, pose(330, 170)).remind) reminds++;
if (reminds !== 1) fail('rappel garde basse ' + reminds);
if (g.guardPct === null || g.guardPct > 70 || g.guardPct < 40) fail('pourcentage garde ' + g.guardPct);

// Coups : 5 jabs (le poignet part loin puis revient en 2 images chacun).
const h = new GuardTracker();
let t = 0;
for (let n = 0; n < 5; n++) {
  for (let i = 0; i < 8; i++) h.push((t += 66), pose(170, 170));
  h.push((t += 66), pose(185, 170, 20));
  h.push((t += 66), pose(170, 170));
}
if (h.hits !== 5) fail('coups ' + h.hits);
// Petits mouvements de garde : aucun coup.
const q = new GuardTracker();
for (let i = 0; i < 100; i++) q.push(i * 66, pose(170 + Math.sin(i / 3) * 6, 170, 160 + Math.cos(i / 4) * 5));
if (q.hits) fail('faux coups ' + q.hits);

console.log('OK');
