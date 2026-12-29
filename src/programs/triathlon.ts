import type { ProgramDay, ProgramExercise, ProgramTemplate } from './programs';

/**
 * Triathlon S en 12 semaines, avec deux séances de haut du corps par semaine.
 * Contrairement aux autres programmes, le contenu change chaque semaine (`schedule`).
 * Les séances de cardio des semaines 4, 8 et 12 sont déjà allégées ici ; la décharge
 * automatique (une série de moins, −10 %) ne joue que sur la musculation.
 */

const lift = (name: string, sets: number, reps: number): ProgramExercise => ({ name, sets, reps });
const cardio = (name: string, v: { km?: number; min?: number }, detail: string): ProgramExercise => ({
  name,
  sets: 1,
  reps: 0,
  km: v.km,
  minutes: v.min,
  detail,
});

const KNEE = 'Douleur au genou : arrête la course et passe au vélo ou à l’elliptique si c’est indolore.';

const upperA = (sets: number): ProgramDay => ({
  name: 'Haut A',
  exercises: [
    lift('Développé militaire', sets, 6),
    lift('Tractions', sets, 6),
    lift('Pompes lestées', 3, 10),
    lift('Curl haltères', 3, 10),
  ],
});

const upperB = (outdoor: boolean): ProgramDay => ({
  name: 'Haut B',
  note: outdoor ? 'Si possible ensuite : environ 20 km de vélo dehors, facile.' : undefined,
  exercises: [
    lift('Rowing haltère', 4, 10),
    lift('Développé couché haltères', 3, 10),
    lift('Élévations latérales', 3, 12),
    lift('Curl marteau', 3, 12),
    lift('Extension triceps haltère', 3, 12),
  ],
});

const bike = (min: number, detail: string, runMin = 0): ProgramDay => ({
  name: 'Vélo',
  category: 'Cardio',
  note: runMin ? KNEE : undefined,
  exercises: [
    cardio('Vélo', { min }, detail),
    ...(runMin ? [cardio('Course à pied', { min: runMin }, 'enchaînée juste après le vélo')] : []),
  ],
});

const run = (min: number, detail: string, legs = true): ProgramDay => ({
  name: 'Course',
  category: legs ? 'Hybride' : 'Cardio',
  note: KNEE,
  exercises: [
    cardio('Course à pied', { min }, detail),
    ...(legs
      ? [lift('Squats', 3, 8), lift('Fentes', 2, 10), { name: 'Gainage latéral', sets: 2, reps: 0, minutes: 1 }, lift('Mollets debout', 3, 15)]
      : []),
  ],
});

/** Distance de la série principale (sans l'échauffement). */
const swim = (km: number, detail: string): ProgramDay => ({
  name: 'Nage',
  category: 'Cardio',
  note: 'Échauffement de 5 à 10 min avant la série.',
  exercises: [cardio('Natation', { km }, detail)],
});

const EASY = 'allure facile';
const INTERVALS = '6 × 400 m avec échauffement, seulement sans aucune douleur (sinon 30 min faciles)';

const BIKE: ProgramDay[] = [
  bike(45, EASY),
  bike(50, EASY),
  bike(60, EASY),
  bike(40, 'facile, semaine allégée'),
  bike(60, 'dont 3 × 8 min soutenues', 10),
  bike(60, 'dont 3 × 8 min soutenues', 10),
  bike(60, 'dont 3 × 8 min soutenues', 10),
  bike(40, 'facile, semaine allégée', 5),
  bike(75, 'dont 2 × 15 min allure course', 15),
  bike(75, 'dont 2 × 15 min allure course', 15),
  bike(75, 'dont 2 × 15 min allure course', 15),
  bike(40, 'facile, dont 3 × 2 min allure course'),
];

const RUN: ProgramDay[] = [
  run(20, EASY),
  run(25, EASY),
  run(30, EASY),
  run(20, 'facile, semaine allégée'),
  run(35, INTERVALS),
  run(35, EASY),
  run(35, INTERVALS),
  run(25, 'facile, semaine allégée'),
  run(35, INTERVALS),
  run(40, EASY),
  run(35, INTERVALS),
  run(20, 'très facile', false),
];

const SWIM: ProgramDay[] = [
  swim(0.5, '10 × 50 m, récup 20 à 30 s'),
  swim(0.6, '12 × 50 m, récup 20 à 30 s'),
  swim(0.8, '8 × 100 m, récup 20 à 30 s'),
  swim(0.5, '5 × 100 m, semaine allégée'),
  swim(0.9, '6 × 150 m, récup 30 s'),
  swim(1.05, '7 × 150 m, récup 30 s'),
  swim(0.8, '4 × 200 m, récup 30 s'),
  swim(0.6, '3 × 200 m, semaine allégée'),
  swim(0.8, '2 × 400 m'),
  swim(0.9, '500 m d’affilée puis 4 × 100 m'),
  swim(0.75, '750 m d’affilée'),
];

const RACE: ProgramDay = {
  name: 'Test S',
  category: 'Cardio',
  note: 'Test complet, ou ta course si tu en as une. Repos le lendemain.',
  exercises: [
    cardio('Natation', { km: 0.75 }, 'pars doucement'),
    cardio('Vélo', { km: 20 }, 'allure régulière'),
    cardio('Course à pied', { km: 5 }, 'accélère seulement à la fin'),
  ],
};

const schedule: ProgramDay[][] = BIKE.map((b, i) => {
  const week = i + 1;
  if (week === 12) return [upperA(3), b, RUN[i], RACE];
  return [upperA(4), b, RUN[i], SWIM[i], upperB(week >= 5 && week % 2 === 1)];
});

export const TRIATHLON_S: ProgramTemplate = {
  id: 'triathlon_s12',
  name: 'Triathlon S + haut du corps',
  level: 'Débutant',
  equipment: 'Salle, piscine et vélo',
  description:
    'Prépare 750 m de natation, 20 km de vélo et 5 km de course en 12 semaines, tout en gardant 2 séances de haut du corps. Semaines plus légères en 4, 8 et 12.',
  weeks: schedule.length,
  deloadEvery: 4,
  days: schedule[0],
  schedule,
};
