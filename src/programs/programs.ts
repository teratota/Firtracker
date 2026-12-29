/**
 * Programmes sur plusieurs semaines : une suite de séances (A, B, C…) répétée chaque semaine,
 * avec une semaine plus légère (décharge) toutes les 4 semaines. La charge de chaque exercice
 * suit la surcharge progressive (src/workouts/overload.ts).
 */
import type { WorkoutCategory } from '../types';
import { TRIATHLON_S } from './triathlon';

export interface ProgramExercise {
  name: string;
  sets: number;
  /** Répétitions visées (ou minutes si `minutes`). */
  reps: number;
  minutes?: number;
  /** Distance visée en km (cardio). */
  km?: number;
  /** Consigne : fractionné, allure… */
  detail?: string;
}

export interface ProgramDay {
  name: string;
  /** Musculation par défaut. */
  category?: WorkoutCategory;
  note?: string;
  exercises: ProgramExercise[];
}

export interface ProgramTemplate {
  id: string;
  name: string;
  level: 'Débutant' | 'Intermédiaire';
  equipment: 'Salle' | 'Haltères' | 'Poids du corps' | 'Salle, piscine et vélo';
  description: string;
  weeks: number;
  /** Une semaine de décharge toutes les N semaines (0 = jamais). */
  deloadEvery: number;
  /** Semaine type, répétée chaque semaine (sauf si `schedule`). */
  days: ProgramDay[];
  /** Séances propres à chaque semaine (index 0 = semaine 1). */
  schedule?: ProgramDay[][];
}

const ex = (name: string, sets: number, reps: number): ProgramExercise => ({ name, sets, reps });
const timed = (name: string, sets: number, minutes: number): ProgramExercise => ({ name, sets, reps: 0, minutes });

export const PROGRAMS: ProgramTemplate[] = [
  {
    id: 'fullbody3',
    name: 'Full body 3 jours',
    level: 'Débutant',
    equipment: 'Salle',
    description: 'Tout le corps à chaque séance, 3 fois par semaine. La base idéale pour progresser vite en force.',
    weeks: 8,
    deloadEvery: 4,
    days: [
      { name: 'A', exercises: [ex('Squats', 3, 8), ex('Développé couché', 3, 8), ex('Rowing barre', 3, 10), ex('Élévations latérales', 2, 12), timed('Gainage', 2, 1)] },
      { name: 'B', exercises: [ex('Soulevé de terre', 3, 5), ex('Développé militaire', 3, 8), ex('Tirage vertical', 3, 10), ex('Fentes', 2, 10), ex('Curl haltères', 2, 12)] },
      { name: 'C', exercises: [ex('Presse à cuisses', 3, 10), ex('Développé incliné', 3, 10), ex('Rowing haltère', 3, 10), ex('Leg curl', 2, 12), ex('Extensions triceps poulie', 2, 12)] },
    ],
  },
  {
    id: 'upperlower4',
    name: 'Haut / Bas 4 jours',
    level: 'Intermédiaire',
    equipment: 'Salle',
    description: 'Haut du corps et jambes en alternance, 4 séances par semaine : plus de volume par muscle.',
    weeks: 8,
    deloadEvery: 4,
    days: [
      { name: 'Haut 1', exercises: [ex('Développé couché', 4, 6), ex('Rowing barre', 4, 8), ex('Développé épaules haltères', 3, 10), ex('Tirage vertical', 3, 10), ex('Curl barre', 2, 10), ex('Barre au front', 2, 10)] },
      { name: 'Bas 1', exercises: [ex('Squats', 4, 6), ex('Soulevé de terre roumain', 3, 8), ex('Leg extension', 3, 12), ex('Mollets debout', 3, 12), ex('Relevés de jambes', 3, 12)] },
      { name: 'Haut 2', exercises: [ex('Développé militaire', 4, 6), ex('Tractions', 4, 8), ex('Développé incliné', 3, 10), ex('Tirage horizontal', 3, 10), ex('Élévations latérales', 3, 15), ex('Face pull', 2, 15)] },
      { name: 'Bas 2', exercises: [ex('Soulevé de terre', 3, 5), ex('Presse à cuisses', 3, 10), ex('Squat bulgare', 3, 10), ex('Leg curl', 3, 12), timed('Gainage', 3, 1)] },
    ],
  },
  {
    id: 'ppl3',
    name: 'Push / Pull / Legs',
    level: 'Intermédiaire',
    equipment: 'Salle',
    description: 'Poussée, tirage, jambes : 3 séances par semaine (ou 6 en enchaînant deux cycles).',
    weeks: 8,
    deloadEvery: 4,
    days: [
      { name: 'Push', exercises: [ex('Développé couché', 4, 8), ex('Développé militaire', 3, 8), ex('Développé incliné', 3, 10), ex('Élévations latérales', 3, 15), ex('Extensions triceps poulie', 3, 12)] },
      { name: 'Pull', exercises: [ex('Tractions', 4, 8), ex('Rowing barre', 3, 8), ex('Tirage horizontal', 3, 10), ex('Face pull', 3, 15), ex('Curl haltères', 3, 12)] },
      { name: 'Legs', exercises: [ex('Squats', 4, 8), ex('Soulevé de terre roumain', 3, 10), ex('Presse à cuisses', 3, 12), ex('Leg curl', 3, 12), ex('Mollets debout', 4, 12)] },
    ],
  },
  {
    id: 'halteres3',
    name: 'Haltères à la maison',
    level: 'Débutant',
    equipment: 'Haltères',
    description: 'Une paire d’haltères suffit : 3 séances complètes par semaine.',
    weeks: 6,
    deloadEvery: 0,
    days: [
      { name: 'A', exercises: [ex('Squat goblet', 3, 12), ex('Développé couché haltères', 3, 10), ex('Rowing haltère', 3, 10), ex('Élévations latérales', 2, 15), ex('Curl marteau', 2, 12)] },
      { name: 'B', exercises: [ex('Fentes', 3, 10), ex('Développé épaules haltères', 3, 10), ex('Pull-over', 3, 12), ex('Extension triceps haltère', 2, 12), timed('Gainage', 3, 1)] },
      { name: 'C', exercises: [ex('Squat bulgare', 3, 10), ex('Pompes', 3, 12), ex('Rowing haltère', 3, 12), ex('Oiseau', 2, 15), ex('Russian twist', 2, 20)] },
    ],
  },
  {
    id: 'pdc3',
    name: 'Poids du corps',
    level: 'Débutant',
    equipment: 'Poids du corps',
    description: 'Sans matériel, 3 séances par semaine : les répétitions montent un peu à chaque séance.',
    weeks: 6,
    deloadEvery: 0,
    days: [
      { name: 'A', exercises: [ex('Squats poids du corps', 3, 15), ex('Pompes', 3, 10), ex('Pont fessier', 3, 15), ex('Crunchs', 3, 15), timed('Gainage', 3, 1)] },
      { name: 'B', exercises: [ex('Fentes', 3, 12), ex('Dips banc', 3, 10), ex('Extensions lombaires', 3, 12), ex('Mountain climbers', 3, 20), timed('Gainage latéral', 2, 1)] },
      { name: 'C', exercises: [ex('Burpees', 3, 10), ex('Pompes', 3, 12), ex('Squats poids du corps', 3, 20), ex('Relevés de jambes', 3, 12), ex('Jumping jacks', 3, 30)] },
    ],
  },
  TRIATHLON_S,
];

export interface ProgramProgress {
  templateId: string;
  startDate: string;
  /** Séances faites, dans l'ordre : « semaine-jour » (1-0, 1-1…). */
  done: string[];
}

export interface NextSession {
  week: number;
  dayIndex: number;
  day: ProgramDay;
  deload: boolean;
  key: string;
}

export const findProgram = (id: string) => PROGRAMS.find((p) => p.id === id) ?? null;

/** Séances d'une semaine donnée (1 = première). */
export const daysOf = (t: ProgramTemplate, week: number): ProgramDay[] => t.schedule?.[week - 1] ?? t.days;

export const totalSessions = (t: ProgramTemplate) => {
  let n = 0;
  for (let w = 1; w <= t.weeks; w++) n += daysOf(t, w).length;
  return n;
};

/** Objectif lisible : « 4 × 6 reps », « 45 min · allure facile »… */
export function exerciseTarget(e: ProgramExercise): string {
  const goal = e.km ? `${String(e.km).replace('.', ',')} km` : e.minutes ? `${e.minutes} min` : `${e.reps} reps`;
  return [e.sets > 1 || e.reps ? `${e.sets} × ${goal}` : goal, e.detail].filter(Boolean).join(' · ');
}

/** Consignes de la séance (cardio et note), pour les notes de l'entraînement. */
export function dayNotes(d: ProgramDay): string {
  return [...d.exercises.filter((e) => e.detail).map((e) => `${e.name} : ${e.detail}`), d.note].filter(Boolean).join('\n');
}

export function isDeloadWeek(t: ProgramTemplate, week: number): boolean {
  return t.deloadEvery > 0 && week % t.deloadEvery === 0;
}

/** Prochaine séance à faire (null quand le programme est terminé). */
export function nextSession(t: ProgramTemplate, p: ProgramProgress): NextSession | null {
  const done = new Set(p.done);
  for (let w = 1; w <= t.weeks; w++) {
    const days = daysOf(t, w);
    for (let d = 0; d < days.length; d++) {
      const key = `${w}-${d}`;
      if (!done.has(key)) return { week: w, dayIndex: d, day: days[d], deload: isDeloadWeek(t, w), key };
    }
  }
  return null;
}

export interface PlannedSet {
  exercise_name: string;
  set_number: number;
  reps: number | null;
  weight_kg: number | null;
  distance_km: number | null;
  duration_minutes: number | null;
}

/** Séries de la séance ; en semaine de décharge, une série de moins par exercice (au moins 1). */
export function sessionSets(day: ProgramDay, deload: boolean): PlannedSet[] {
  const out: PlannedSet[] = [];
  for (const e of day.exercises) {
    const n = deload ? Math.max(1, e.sets - 1) : e.sets;
    for (let i = 1; i <= n; i++) {
      out.push({
        exercise_name: e.name,
        set_number: i,
        reps: e.minutes || e.km ? null : e.reps,
        weight_kg: null,
        distance_km: e.km ?? null,
        duration_minutes: e.minutes ?? null,
      });
    }
  }
  return out;
}

/** Charge allégée de 10 % en décharge, arrondie au demi-kilo. */
export const deloadWeight = (kg: number) => Math.round(kg * 0.9 * 2) / 2;
