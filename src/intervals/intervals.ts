/**
 * Minuteur d'intervalles : Tabata, EMOM, AMRAP et circuit transformés en une suite de phases.
 * Sans dépendance (testé par scripts/test-intervals.ts).
 */

export type IntervalMode = 'tabata' | 'emom' | 'amrap' | 'circuit';

export interface IntervalConfig {
  mode: IntervalMode;
  /** Secondes d'effort (Tabata, circuit). */
  work: number;
  /** Secondes de repos entre deux efforts (Tabata, circuit). */
  rest: number;
  /** Tours (Tabata, circuit) ou minutes (EMOM). */
  rounds: number;
  /** Durée totale en minutes (AMRAP). */
  minutes: number;
  /** Exercices du circuit (un effort par exercice et par tour). */
  exercises: string[];
  /** Repos entre deux tours du circuit (s). */
  roundRest: number;
}

export interface Phase {
  kind: 'prep' | 'work' | 'rest';
  label: string;
  seconds: number;
  /** « Tour 3/8 » */
  round: string;
}

export const MODES: { id: IntervalMode; label: string; help: string }[] = [
  { id: 'tabata', label: 'Tabata', help: 'Effort / repos répétés (classique : 8 × 20 s / 10 s).' },
  { id: 'emom', label: 'EMOM', help: 'Chaque minute, fais tes reps puis récupère le reste de la minute.' },
  { id: 'amrap', label: 'AMRAP', help: 'Un maximum de tours en un temps donné.' },
  { id: 'circuit', label: 'Circuit', help: 'Une liste d’exercices enchaînés, plusieurs tours.' },
];

export const DEFAULT_CONFIG: IntervalConfig = {
  mode: 'tabata',
  work: 20,
  rest: 10,
  rounds: 8,
  minutes: 12,
  exercises: ['Burpees', 'Squats poids du corps', 'Pompes', 'Mountain climbers'],
  roundRest: 60,
};

const PREP = 10;

export function buildPhases(c: IntervalConfig): Phase[] {
  const out: Phase[] = [{ kind: 'prep', label: 'Prépare-toi', seconds: PREP, round: '' }];
  if (c.mode === 'tabata') {
    for (let i = 1; i <= c.rounds; i++) {
      const round = `Tour ${i}/${c.rounds}`;
      out.push({ kind: 'work', label: 'Effort', seconds: c.work, round });
      if (i < c.rounds && c.rest > 0) out.push({ kind: 'rest', label: 'Repos', seconds: c.rest, round });
    }
  } else if (c.mode === 'emom') {
    for (let i = 1; i <= c.rounds; i++) out.push({ kind: 'work', label: `Minute ${i}`, seconds: 60, round: `Minute ${i}/${c.rounds}` });
  } else if (c.mode === 'amrap') {
    out.push({ kind: 'work', label: 'Max de tours', seconds: c.minutes * 60, round: `${c.minutes} min` });
  } else {
    const ex = c.exercises.filter((e) => e.trim());
    for (let r = 1; r <= c.rounds; r++) {
      ex.forEach((name, i) => {
        const round = `Tour ${r}/${c.rounds} · ${i + 1}/${ex.length}`;
        out.push({ kind: 'work', label: name, seconds: c.work, round });
        const last = i === ex.length - 1;
        if (!last && c.rest > 0) out.push({ kind: 'rest', label: `Repos · ensuite ${ex[i + 1]}`, seconds: c.rest, round });
        if (last && r < c.rounds && c.roundRest > 0) out.push({ kind: 'rest', label: 'Repos entre les tours', seconds: c.roundRest, round });
      });
    }
  }
  return out;
}

export const totalSeconds = (phases: Phase[]) => phases.reduce((t, p) => t + p.seconds, 0);

/** Phase en cours à `elapsed` secondes du début (null = terminé). */
export function phaseAt(phases: Phase[], elapsed: number): { index: number; remaining: number } | null {
  let t = 0;
  for (let i = 0; i < phases.length; i++) {
    t += phases[i].seconds;
    if (elapsed < t) return { index: i, remaining: t - elapsed };
  }
  return null;
}

/** Titre de séance : « Tabata 8 × 20 s / 10 s ». */
export function sessionTitle(c: IntervalConfig): string {
  if (c.mode === 'tabata') return `Tabata ${c.rounds} × ${c.work} s / ${c.rest} s`;
  if (c.mode === 'emom') return `EMOM ${c.rounds} min`;
  if (c.mode === 'amrap') return `AMRAP ${c.minutes} min`;
  return `Circuit ${c.rounds} tours`;
}
