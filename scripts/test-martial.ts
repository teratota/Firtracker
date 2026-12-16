import { bounds, cycleMs, frameAt, phaseStart, skeleton } from '../src/martial/pose.ts';
import { MARTIAL_COMBOS, TECHNIQUES, techniquesOf } from '../src/martial/techniques.ts';
import type { MartialId } from '../src/martial/techniques.ts';
import { buildPlan, comboSpeech, DEFAULT_BOXING, segmentAt, speakSeconds, STRIKES, strikeLabel } from '../src/boxing/boxing.ts';
import type { BoxingConfig, Level } from '../src/boxing/boxing.ts';
import { parseVoiceCommand } from '../src/form/voice.ts';
import { STRIKE_ANIMS } from '../src/boxing/strikeAnims.ts';
import { project } from '../src/martial/pose.ts';

const fail = (m: string) => {
  throw new Error(m);
};

const ids = Object.keys(TECHNIQUES) as MartialId[];
if (techniquesOf('karate').length < 12 || techniquesOf('kungfu').length < 10) fail('wiki trop court');

// Animations : wiki karaté / kung-fu et coups de boxe, mêmes contrôles.
type Anim = { name: string; anim: (typeof TECHNIQUES)[MartialId]['anim']; strike: boolean };
const anims: Anim[] = [
  ...ids.map((id) => ({ name: id, anim: TECHNIQUES[id].anim, strike: !TECHNIQUES[id].defense })),
  ...Object.entries(STRIKE_ANIMS).map(([k, v]) => ({ name: 'boxe ' + k, anim: v.anim, strike: !STRIKES[k as keyof typeof STRIKES].defense })),
];
if (Object.keys(STRIKE_ANIMS).length !== 16) fail('animations de boxe manquantes');
for (const { name: id, anim, strike } of anims) {
  const t = { anim, defense: !strike };

  if (t.anim.length < 2) fail(`${id} : animation trop courte`);
  // Animation : rien sous le sol, un pied au sol, membres de longueur constante, aucune valeur absurde.
  const total = cycleMs(t.anim);
  if (total < 800 || total > 6000) fail(`${id} : durée de boucle ${total}`);
  for (let ms = 0; ms < total; ms += 25) {
    const f = frameAt(t.anim, ms);
    const s = skeleton(f.pose);
    for (const [k, p] of Object.entries(s)) {
      if (typeof p !== 'object') continue;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) fail(`${id} : ${k} non fini`);
      if (p.y > 0.01) fail(`${id} : ${k} sous le sol à ${ms} ms`);
    }
    if (Math.abs(Math.max(s.footL.y, s.footR.y)) > 0.01 && !(f.pose.lift ?? 0)) fail(`${id} : aucun pied au sol`);
    if (s.head.y > -50) fail(`${id} : tête trop basse (${s.head.y.toFixed(0)}) à ${ms} ms`);
  }
  // Pas à pas : chaque phase affichée correspond bien à sa pose.
  for (let i = 0; i < t.anim.length; i++) if (frameAt(t.anim, phaseStart(t.anim, i)).index !== i) fail(`${id} : phase ${i}`);
  const b = bounds(t.anim);
  const bw = b.max.x - b.min.x;
  const bh = b.max.y - b.min.y;
  const bz = b.max.z - b.min.z;
  if (bw > 200 || bh > 160 || bz > 80) fail(`${id} : cadre ${bw.toFixed(0)}×${bh.toFixed(0)}×${bz.toFixed(0)}`);
  // Une frappe montre un impact, un blocage n'en a pas forcément.
  if (!t.defense && !t.anim.some((k) => k.hit)) fail(`${id} : pas d’impact`);
}

for (const id of ids) {
  const t = TECHNIQUES[id];
  if (!t.name || !t.native || !t.meaning || !t.summary) fail(`${id} : fiche incomplète`);
  if (t.steps.length < 3 || !t.keys.length || !t.errors.length) fail(`${id} : étapes, points clés ou erreurs manquants`);
  // Les noms prononcés ne doivent jamais déclencher une commande vocale.
  for (const s of [t.say, t.plain.replace('{av}', 'gauche').replace('{ar}', 'droit')]) if (parseVoiceCommand(s)) fail(`${id} : commande vocale dans « ${s} »`);
}

// Projection : de profil, la cible est à droite ; de face, le côté avant est à gauche de l'écran.
const c0 = { x: 0, y: 0, z: 0 };
if (!(project({ x: 10, y: 0, z: 0 }, { yaw: 0, pitch: 0 }, c0).x > 0)) fail('profil');
if (!(project({ x: 0, y: 0, z: 10 }, { yaw: 90, pitch: 0 }, c0).x < 0)) fail('face');
if (!(project({ x: 10, y: 0, z: 0 }, { yaw: 90, pitch: 0 }, c0).depth < 260)) fail('de face, la cible est vers la caméra');

// Tous les enchaînements utilisent des techniques de leur discipline.
for (const d of ['karate', 'kungfu'] as const)
  for (const c of MARTIAL_COMBOS[d]) for (const s of c.combo) if (TECHNIQUES[s].discipline !== d) fail(`${s} hors ${d}`);

// Séances au sac en karaté et kung-fu.
for (const discipline of ['karate', 'kungfu'] as const) {
  const seen = new Set<string>();
  for (const level of ['debutant', 'intermediaire', 'avance'] as Level[]) {
    for (const defense of [false, true]) {
      for (const style of ['noms', 'simple'] as const) {
        const c: BoxingConfig = { ...DEFAULT_BOXING, discipline, level, defense, style, rounds: 6, roundSec: 180 };
        for (let seed = 1; seed <= 15; seed++) {
          const plan = buildPlan(c, seed);
          const combos = plan.calls.filter((x) => x.kind === 'combo');
          if (combos.length < (c.rounds * c.roundSec) / 12) fail(`${discipline} ${level} peu de consignes ${combos.length}`);
          for (const x of combos) {
            const seg = plan.segments[segmentAt(plan, x.t)!.index];
            if (seg.kind !== 'round') fail('consigne hors round');
            if (x.t + speakSeconds(x.say) > seg.start + seg.seconds - 10 + 0.6) fail(`${discipline} consigne dans les 10 dernières s`);
            for (const s of x.combo!) {
              if (!(s in TECHNIQUES) || TECHNIQUES[s as MartialId].discipline !== discipline) fail(`${discipline} : coup étranger ${s}`);
              seen.add(s);
            }
            if (!defense && x.combo!.some((s) => STRIKES[s].defense)) fail('blocage non demandé');
          }
          const spoken = plan.calls.filter((x) => x.kind !== 'countdown');
          for (let i = 1; i < spoken.length; i++) {
            const a = spoken[i - 1];
            const b = spoken[i];
            if (a.kind !== 'end' && b.t - a.t < speakSeconds(a.say) - 0.05 && a.kind !== 'burst' && a.kind !== 'last10') fail(`${discipline} chevauchement ${a.say} / ${b.say}`);
          }
          for (const x of plan.calls) {
            if (parseVoiceCommand(x.say)) fail(`commande vocale dans « ${x.say} »`);
            if (/\bboxe\b|gants/i.test(x.say)) fail(`vocabulaire de boxe en ${discipline} : « ${x.say} »`);
          }
        }
      }
    }
  }
  // Toutes les techniques des enchaînements finissent par être demandées.
  for (const c of MARTIAL_COMBOS[discipline]) for (const s of c.combo) if (!seen.has(s)) fail(`${discipline} : ${s} jamais demandé`);
}

if (comboSpeech(['kizamiZuki', 'gyakuZuki'], 'noms') !== 'kizami zouki, guiakou zouki') fail('noms japonais');
if (comboSpeech(['kizamiZuki', 'gyakuZuki'], 'simple', 'gaucher') !== 'coup de poing droit, coup de poing gauche') fail('français gaucher');
if (strikeLabel('maeGeri', 'noms', 'display') !== 'Mae-geri') fail('affichage');
// Le style « numéros » retombe sur les noms pour le karaté.
if (strikeLabel('oiZuki', 'numeros', 'speech') !== 'oï zouki') fail('numéros karaté');
// La boxe n'a pas changé.
if (buildPlan(DEFAULT_BOXING, 3).calls.some((c) => c.combo?.some((s) => s in TECHNIQUES))) fail('technique martiale en boxe');

console.log('OK');
