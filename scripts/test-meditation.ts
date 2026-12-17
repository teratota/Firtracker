import { AUDIO_INDEX } from '../src/meditation/audioIndex.ts';
import { allPhrases, blockAt, breathAt, buildMeditation, cycleSeconds, MAX_GAP, MAX_GAP_SLEEP, PROGRAMS, speakSeconds, streak } from '../src/meditation/meditation.ts';
import { pickVoice, rankFrenchVoices } from '../src/meditation/voices.ts';
import { parseVoiceCommand } from '../src/form/voice.ts';

const fail = (m: string) => {
  throw new Error(m);
};

for (const prog of PROGRAMS) {
  for (const minutes of prog.durations) {
    const plan = buildMeditation(prog.id, minutes);
    const target = minutes * 60;
    // Durée proche de celle demandée (±15 %, au moins 40 s).
    if (Math.abs(plan.total - target) > Math.max(40, target * 0.15)) fail(`${prog.id} ${minutes} min : durée ${plan.total}`);
    // Blocs contigus, dans la séance.
    for (let i = 1; i < plan.blocks.length; i++) {
      const a = plan.blocks[i - 1];
      if (Math.abs(a.start + a.seconds - plan.blocks[i].start) > 0.01) fail(`${prog.id} blocs non contigus ${i}`);
    }
    const last = plan.blocks[plan.blocks.length - 1];
    if (last.start + last.seconds > plan.total) fail(`${prog.id} dépasse la fin`);
    // Annonces triées, dans la séance, sans chevauchement entre consignes parlées.
    const guides = plan.cues.filter((c) => c.kind === 'guide');
    for (let i = 1; i < plan.cues.length; i++) if (plan.cues[i].t < plan.cues[i - 1].t) fail(`${prog.id} annonces non triées`);
    for (let i = 1; i < guides.length; i++) {
      if (guides[i - 1].t + speakSeconds(guides[i - 1].say) > guides[i].t + 0.01) fail(`${prog.id} ${minutes} chevauchement « ${guides[i - 1].say} »`);
    }
    for (const c of plan.cues) {
      if (c.t < 0 || c.t > plan.total) fail(`${prog.id} annonce hors séance`);
      // L'app ne doit jamais prononcer un mot de commande vocale (go, pause, stop…).
      if (c.say && parseVoiceCommand(c.say)) fail(`${prog.id} mot de commande dans « ${c.say} »`);
    }
    // Une consigne « inspire / expire » ne tombe pas pendant une consigne parlée.
    for (const br of plan.cues.filter((c) => c.kind === 'breath')) {
      for (const g of guides) if (br.t > g.t && br.t < g.t + speakSeconds(g.say) - 0.01) fail(`${prog.id} souffle pendant « ${g.say} »`);
    }
    // Jamais de long silence : la voix ne doit pas sembler arrêtée (sauf fin de l'endormissement, plus espacée).
    const spoken = plan.cues.filter((c) => c.say);
    const maxGap = prog.id === 'sommeil' ? MAX_GAP_SLEEP : MAX_GAP;
    let prevEnd = 0;
    for (const c of spoken) {
      if (c.t - prevEnd > maxGap + 0.01) fail(`${prog.id} ${minutes} min : silence de ${Math.round(c.t - prevEnd)} s avant « ${c.say} » à ${Math.round(c.t)} s`);
      prevEnd = Math.max(prevEnd, c.t + speakSeconds(c.say));
    }
    if (plan.total - prevEnd > maxGap + 4) fail(`${prog.id} ${minutes} min : silence final ${Math.round(plan.total - prevEnd)} s`);
    if (!blockAt(plan, 0) || blockAt(plan, plan.total) !== null) fail(`${prog.id} blockAt`);
    // Cloche de fin sauf pour l'endormissement.
    const bells = plan.cues.filter((c) => c.kind === 'bell').length;
    if (bells !== (prog.id === 'sommeil' ? 1 : 2)) fail(`${prog.id} cloches ${bells}`);
  }
}

// Respiration : phases et remplissage du cercle.
const coh = PROGRAMS.find((p) => p.id === 'coherence')!.pattern;
if (cycleSeconds(coh) !== 10) fail('cycle cohérence');
if (breathAt(coh, 0).phase !== 'inhale' || breathAt(coh, 0).fill !== 0) fail('début inspiration');
if (Math.abs(breathAt(coh, 5).fill - 1) > 1e-9 || breathAt(coh, 5).phase !== 'exhale') fail('fin inspiration');
if (breathAt(coh, 12).phase !== 'inhale') fail('cycle suivant');
const carre = PROGRAMS.find((p) => p.id === 'carre')!.pattern;
const phases = [0.5, 4.5, 8.5, 12.5].map((t) => breathAt(carre, t).phase).join(',');
if (phases !== 'inhale,hold,exhale,holdOut') fail('carré ' + phases);
if (breathAt(carre, 6).fill !== 1 || breathAt(carre, 14).fill !== 0) fail('rétentions');

// Série de jours.
const logs = [
  { date: '2026-12-16', program: 'coherence' as const, minutes: 5 },
  { date: '2026-12-15', program: 'scan' as const, minutes: 10 },
  { date: '2026-12-14', program: 'scan' as const, minutes: 10 },
  { date: '2026-12-12', program: 'scan' as const, minutes: 10 },
];
if (streak(logs, '2026-12-16') !== 3) fail('série ' + streak(logs, '2026-12-16'));
if (streak(logs, '2026-12-17') !== 3) fail('série depuis hier');
if (streak(logs, '2026-12-18') !== 0) fail('série cassée');

// Choix de voix : française, haute qualité, hors ligne d'abord.
const voices = [
  { identifier: 'en-us-x-sfg-local', name: 'en', quality: 'Enhanced', language: 'en-US' },
  { identifier: 'fr-FR-language', name: 'g', quality: 'Default', language: 'fr-FR' },
  { identifier: 'fr-fr-x-frc-network', name: 'n', quality: 'Enhanced', language: 'fr-FR' },
  { identifier: 'fr-fr-x-frd-local', name: 'l', quality: 'Enhanced', language: 'fr-FR' },
  { identifier: 'fr-ca-x-cab-local', name: 'c', quality: 'Enhanced', language: 'fr-CA' },
];
const ranked = rankFrenchVoices(voices).map((v) => v.identifier).join(',');
if (ranked !== 'fr-fr-x-frd-local,fr-fr-x-frc-network,fr-ca-x-cab-local,fr-FR-language') fail('voix ' + ranked);
if (pickVoice(voices) !== 'fr-fr-x-frd-local') fail('meilleure voix');
if (pickVoice(voices, 'fr-ca-x-cab-local') !== 'fr-ca-x-cab-local') fail('voix choisie');
if (pickVoice(voices, 'disparue') !== 'fr-fr-x-frd-local') fail('voix disparue');
if (pickVoice([{ identifier: 'x', name: 'x', quality: 'Default', language: 'fra-FRA' }]) !== 'x') fail('code langue sur 3 lettres');

// Chaque phrase prononcée a sa piste enregistrée (sinon : relancer scripts/generate-meditation-audio.py).
const missing = allPhrases().filter((p) => !AUDIO_INDEX[p]);
if (missing.length) fail(`${missing.length} phrase(s) sans piste audio, ex. « ${missing[0]} »`);

console.log('test-meditation OK');
