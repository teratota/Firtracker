import { DIFFICULTY, Match, PAUSE_MS, ROUND_MS } from '../src/fight/match.ts';
import type { MatchEvent } from '../src/fight/match.ts';
import type { DefenseState } from '../src/fight/strikes.ts';

const fail = (m: string) => {
  throw new Error(m);
};

/** Fait tourner le combat par pas de 50 ms en appliquant `def(t)` comme défense. */
function run(m: Match, from: number, to: number, def: (t: number) => DefenseState, onEv?: (e: MatchEvent, t: number) => void) {
  for (let t = from; t <= to; t += 50) for (const e of m.update(t, def(t))) onEv?.(e, t);
}

// Toujours une attaque, toujours un direct (rnd = 0).
const always = () => 0;

// Sans défense : le direct annoncé touche, après le temps d'armé.
{
  const m = new Match('moyen', always);
  let announce = -1;
  let hit = -1;
  run(m, 0, 8000, () => 'garde-basse', (e, t) => {
    if (e.kind === 'annonce' && announce < 0) announce = t;
    if (e.kind === 'touche-toi' && hit < 0) hit = t;
  });
  if (announce < 0 || hit < 0) fail('pas d’attaque');
  if (Math.abs(hit - announce - DIFFICULTY.moyen.windupMs) > 60) fail(`délai annonce → impact ${hit - announce}`);
  if (!(m.me < 100)) fail('pas de dégâts');
}

// Esquive sur un direct : évité, et le contre fait plus mal.
{
  const m = new Match('moyen', always);
  let evite = -1;
  run(m, 0, 6000, () => 'esquive-gauche', (e, t) => {
    if (e.kind === 'evite' && evite < 0) evite = t;
  });
  if (evite < 0 || m.me !== 100) fail('esquive non prise en compte');
  const before = m.opp;
  const ev = m.playerHit(evite + 300);
  if (ev[0]?.kind !== 'contre' || before - m.opp !== 12) fail('contre : ' + JSON.stringify(ev));
}

// Crochet (rnd 0,7 → crochet) : une esquive latérale ne suffit pas, se baisser oui.
{
  const seq = [0, 0.7];
  let i = 0;
  const r = () => seq[i++ % 2];
  const a = new Match('moyen', r);
  run(a, 0, 6000, () => 'esquive-droite');
  if (!(a.me < 100)) fail('crochet esquivé latéralement');
  i = 0;
  const b = new Match('moyen', r);
  run(b, 0, 6000, () => 'baisse');
  if (b.me !== 100 || b.stats.evites < 1) fail('crochet non évité en se baissant');
}

// Garde haute : bloqué, dégâts réduits.
{
  const m = new Match('difficile', always);
  run(m, 0, 4000, () => 'garde');
  if (!(m.stats.bloques >= 1 && m.me > 100 - DIFFICULTY.difficile.dmg)) fail('garde : ' + m.me);
}

// Tes coups : dans sa garde 3, quand il est découvert 8 ; KO à 0.
{
  const m = new Match('facile', () => 0.99); // jamais d'attaque : il ouvre sa garde
  m.update(0, 'garde');
  m.playerHit(100);
  if (m.opp !== 97) fail('coup dans la garde ' + m.opp);
  let t = 0;
  while (m.oppAction() !== 'ouvert' && t < 10000) m.update((t += 50), 'garde');
  m.playerHit(t + 10);
  if (m.opp !== 89) fail('coup sur garde ouverte ' + m.opp);
  for (let k = 0; k < 40 && m.phase !== 'fin'; k++) m.playerHit(t + 20 + k);
  if (m.phase !== 'fin' || m.winner !== 'toi' || !m.byKo) fail('KO');
}

// Rounds : 3 × 1 min avec pauses, puis victoire aux points.
{
  const m = new Match('facile', () => 0.99);
  const rounds: string[] = [];
  run(m, 0, 3 * ROUND_MS + 2 * PAUSE_MS + 500, () => 'garde', (e) => {
    if (e.kind === 'round' || e.kind === 'pause' || e.kind === 'fin') rounds.push(e.kind);
  });
  if (rounds.join(',') !== 'round,pause,round,pause,round,fin') fail('déroulé ' + rounds.join(','));
  if (m.winner !== 'toi' || m.byKo) fail('victoire aux points');
}

console.log('test-match OK');
