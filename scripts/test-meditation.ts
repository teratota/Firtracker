import { blockAt, breathAt, buildMeditation, cycleSeconds, PROGRAMS, speakSeconds, streak } from '../src/meditation/meditation.ts';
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

console.log('test-meditation OK');
