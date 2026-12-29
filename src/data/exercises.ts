/**
 * Bibliothèque d'exercices de musculation et de CrossFit.
 *
 * Dépense énergétique estimée avec les valeurs MET du 2024 Adult Compendium of Physical Activities
 * (Herrmann et al., J Sport Health Sci 2024 — https://pacompendium.com) :
 *   kcal = MET × poids (kg) × durée (h)
 * Codes utilisés :
 *   02052 = 5.0  musculation squat / soulevé de terre
 *   02050 = 6.0  musculation intense (power lifting, bodybuilding)
 *   02054 = 3.5  musculation, exercices variés 8-15 reps
 *   02022 = 3.8  callisthénie modérée (pompes, tractions, fentes)
 *   02024 = 2.8  callisthénie légère (crunchs, gainage)
 *   02020 = 7.5  callisthénie intense (burpees, jumping jacks, battle ropes)
 *   02058 = 9.8  kettlebell swings
 *   02068 = 11.0 corde à sauter
 *   02070 = 7.3  rameur, effort soutenu
 *   15110 = 5.5  boxe, sac de frappe
 * Les valeurs du Compendium portent sur la séance (temps de repos inclus) : c'est pourquoi le calcul
 * par série ajoute le temps de repos entre séries.
 */

export type MuscleGroup = 'Pectoraux' | 'Dos' | 'Épaules' | 'Bras' | 'Jambes' | 'Fessiers' | 'Abdos' | 'Full body';

export const MUSCLE_GROUPS: MuscleGroup[] = [
  'Pectoraux',
  'Dos',
  'Épaules',
  'Bras',
  'Jambes',
  'Fessiers',
  'Abdos',
  'Full body',
];

/** Filtres de la bibliothèque : un groupe musculaire, ou tous les mouvements de CrossFit. */
export type ExerciseFilter = MuscleGroup | 'CrossFit';

export type Equipment = 'Barre' | 'Haltères' | 'Machine' | 'Poulie' | 'Poids du corps' | 'Kettlebell' | 'Autre';

export interface ExerciseDef {
  name: string;
  group: MuscleGroup;
  equipment: Equipment;
  /** Intensité MET (Compendium 2024). */
  met: number;
  /** Secondes par répétition (tempo moyen). */
  secPerRep: number;
  /** Exercice chronométré (gainage, corde…) : on saisit des minutes plutôt que des reps. */
  timed?: boolean;
  /** Mouvement courant en CrossFit (filtre « CrossFit » de la bibliothèque). */
  crossfit?: boolean;
  /** Technique ou très exigeant : jamais proposé par le générateur, à choisir soi-même. */
  advanced?: boolean;
  aliases?: string[];
}

const W = 3.5; // musculation classique (02054)
const HEAVY = 5.0; // squat / soulevé de terre (02052)
const VIG = 6.0; // polyarticulaire lourd (02050)
const BW = 3.8; // poids du corps modéré (02022)
const LIGHT = 2.8; // abdos légers (02024)
const CAL_V = 7.5; // callisthénie intense (02020)

export const EXERCISES: ExerciseDef[] = [
  // Pectoraux
  { name: 'Développé couché', group: 'Pectoraux', equipment: 'Barre', met: VIG, secPerRep: 3.5, aliases: ['bench', 'bench press', 'dc'] },
  { name: 'Développé incliné', group: 'Pectoraux', equipment: 'Barre', met: VIG, secPerRep: 3.5 },
  { name: 'Développé couché haltères', group: 'Pectoraux', equipment: 'Haltères', met: W, secPerRep: 3.5 },
  { name: 'Écarté haltères', group: 'Pectoraux', equipment: 'Haltères', met: W, secPerRep: 3.5 },
  { name: 'Écarté à la poulie', group: 'Pectoraux', equipment: 'Poulie', met: W, secPerRep: 3, aliases: ['cable fly', 'vis-à-vis'] },
  { name: 'Pec deck', group: 'Pectoraux', equipment: 'Machine', met: W, secPerRep: 3, aliases: ['butterfly'] },
  { name: 'Pompes', group: 'Pectoraux', equipment: 'Poids du corps', met: BW, secPerRep: 2, crossfit: true, aliases: ['push-up', 'push up'] },
  { name: 'Pompes lestées', group: 'Pectoraux', equipment: 'Poids du corps', met: BW, secPerRep: 2.5 },
  { name: 'Dips', group: 'Pectoraux', equipment: 'Poids du corps', met: BW, secPerRep: 2.5 },

  // Dos
  { name: 'Tractions', group: 'Dos', equipment: 'Poids du corps', met: BW, secPerRep: 3, crossfit: true, aliases: ['pull-up', 'pull up', 'traction'] },
  { name: 'Tirage vertical', group: 'Dos', equipment: 'Poulie', met: W, secPerRep: 3, aliases: ['lat pulldown', 'tirage poitrine'] },
  { name: 'Tirage horizontal', group: 'Dos', equipment: 'Poulie', met: W, secPerRep: 3, aliases: ['rowing poulie', 'seated row'] },
  { name: 'Rowing barre', group: 'Dos', equipment: 'Barre', met: VIG, secPerRep: 3, aliases: ['barbell row'] },
  { name: 'Rowing haltère', group: 'Dos', equipment: 'Haltères', met: W, secPerRep: 3, aliases: ['dumbbell row'] },
  { name: 'Soulevé de terre', group: 'Dos', equipment: 'Barre', met: HEAVY, secPerRep: 4, crossfit: true, aliases: ['deadlift', 'sdt'] },
  { name: 'Pull-over', group: 'Dos', equipment: 'Haltères', met: W, secPerRep: 3 },
  { name: 'Extensions lombaires', group: 'Dos', equipment: 'Poids du corps', met: BW, secPerRep: 2.5, aliases: ['hyperextension'] },

  // Épaules
  { name: 'Développé militaire', group: 'Épaules', equipment: 'Barre', met: VIG, secPerRep: 3, aliases: ['overhead press', 'ohp'] },
  { name: 'Développé épaules haltères', group: 'Épaules', equipment: 'Haltères', met: W, secPerRep: 3, aliases: ['développé arnold'] },
  { name: 'Élévations latérales', group: 'Épaules', equipment: 'Haltères', met: W, secPerRep: 2.5, aliases: ['lateral raise'] },
  { name: 'Élévations frontales', group: 'Épaules', equipment: 'Haltères', met: W, secPerRep: 2.5 },
  { name: 'Oiseau', group: 'Épaules', equipment: 'Haltères', met: W, secPerRep: 2.5, aliases: ['rear delt'] },
  { name: 'Face pull', group: 'Épaules', equipment: 'Poulie', met: W, secPerRep: 2.5 },
  { name: 'Shrug', group: 'Épaules', equipment: 'Haltères', met: W, secPerRep: 2, aliases: ['haussements d\'épaules'] },

  // Bras
  { name: 'Curl haltères', group: 'Bras', equipment: 'Haltères', met: W, secPerRep: 2.5, aliases: ['curl'] },
  { name: 'Curl barre', group: 'Bras', equipment: 'Barre', met: W, secPerRep: 2.5 },
  { name: 'Curl marteau', group: 'Bras', equipment: 'Haltères', met: W, secPerRep: 2.5, aliases: ['hammer curl'] },
  { name: 'Curl pupitre', group: 'Bras', equipment: 'Machine', met: W, secPerRep: 2.5 },
  { name: 'Extensions triceps poulie', group: 'Bras', equipment: 'Poulie', met: W, secPerRep: 2.5, aliases: ['pushdown', 'triceps poulie'] },
  { name: 'Barre au front', group: 'Bras', equipment: 'Barre', met: W, secPerRep: 3, aliases: ['skull crusher'] },
  { name: 'Extension triceps haltère', group: 'Bras', equipment: 'Haltères', met: W, secPerRep: 2.5 },
  { name: 'Dips banc', group: 'Bras', equipment: 'Poids du corps', met: BW, secPerRep: 2.5 },

  // Jambes
  { name: 'Squats', group: 'Jambes', equipment: 'Barre', met: HEAVY, secPerRep: 4, aliases: ['squat', 'back squat'] },
  { name: 'Front squat', group: 'Jambes', equipment: 'Barre', met: HEAVY, secPerRep: 4, crossfit: true },
  { name: 'Squat goblet', group: 'Jambes', equipment: 'Haltères', met: W, secPerRep: 3 },
  { name: 'Presse à cuisses', group: 'Jambes', equipment: 'Machine', met: HEAVY, secPerRep: 3.5, aliases: ['leg press', 'presse'] },
  { name: 'Fentes', group: 'Jambes', equipment: 'Haltères', met: BW, secPerRep: 3, aliases: ['lunges', 'fente'] },
  { name: 'Squat bulgare', group: 'Jambes', equipment: 'Haltères', met: BW, secPerRep: 3.5, aliases: ['bulgarian split squat'] },
  { name: 'Leg extension', group: 'Jambes', equipment: 'Machine', met: W, secPerRep: 2.5, aliases: ['extension jambes'] },
  { name: 'Leg curl', group: 'Jambes', equipment: 'Machine', met: W, secPerRep: 2.5, aliases: ['ischios machine'] },
  { name: 'Soulevé de terre roumain', group: 'Jambes', equipment: 'Barre', met: HEAVY, secPerRep: 4, aliases: ['rdl', 'romanian deadlift'] },
  { name: 'Mollets debout', group: 'Jambes', equipment: 'Machine', met: W, secPerRep: 2, aliases: ['calf raise', 'mollets'] },
  { name: 'Squats poids du corps', group: 'Jambes', equipment: 'Poids du corps', met: BW, secPerRep: 2, crossfit: true, aliases: ['air squat'] },

  // Fessiers
  { name: 'Hip thrust', group: 'Fessiers', equipment: 'Barre', met: HEAVY, secPerRep: 3, aliases: ['hip-thrust'] },
  { name: 'Pont fessier', group: 'Fessiers', equipment: 'Poids du corps', met: BW, secPerRep: 2.5, aliases: ['glute bridge'] },
  { name: 'Abduction machine', group: 'Fessiers', equipment: 'Machine', met: W, secPerRep: 2.5 },
  { name: 'Kickback poulie', group: 'Fessiers', equipment: 'Poulie', met: W, secPerRep: 2.5 },

  // Abdos
  { name: 'Crunchs', group: 'Abdos', equipment: 'Poids du corps', met: LIGHT, secPerRep: 2, aliases: ['crunch'] },
  { name: 'Gainage', group: 'Abdos', equipment: 'Poids du corps', met: LIGHT, secPerRep: 1, timed: true, aliases: ['planche', 'plank'] },
  { name: 'Gainage latéral', group: 'Abdos', equipment: 'Poids du corps', met: LIGHT, secPerRep: 1, timed: true, aliases: ['side plank'] },
  { name: 'Relevés de jambes', group: 'Abdos', equipment: 'Poids du corps', met: BW, secPerRep: 2.5, aliases: ['leg raise'] },
  { name: 'Russian twist', group: 'Abdos', equipment: 'Poids du corps', met: BW, secPerRep: 1.5 },
  { name: 'Roulette abdos', group: 'Abdos', equipment: 'Autre', met: BW, secPerRep: 3, aliases: ['ab wheel'] },
  { name: 'Mountain climbers', group: 'Abdos', equipment: 'Poids du corps', met: CAL_V, secPerRep: 1, aliases: ['mountain climber'] },

  // Full body
  { name: 'Burpees', group: 'Full body', equipment: 'Poids du corps', met: CAL_V, secPerRep: 3, crossfit: true, aliases: ['burpee'] },
  { name: 'Jumping jacks', group: 'Full body', equipment: 'Poids du corps', met: CAL_V, secPerRep: 1, aliases: ['jumping jack'] },
  { name: 'Kettlebell swing', group: 'Full body', equipment: 'Kettlebell', met: 9.8, secPerRep: 1.5, crossfit: true, aliases: ['swing'] },
  { name: 'Thruster', group: 'Full body', equipment: 'Barre', met: VIG, secPerRep: 3, crossfit: true },
  { name: 'Battle ropes', group: 'Full body', equipment: 'Autre', met: CAL_V, secPerRep: 1, timed: true, crossfit: true, aliases: ['corde ondulatoire'] },
  { name: 'Corde à sauter', group: 'Full body', equipment: 'Autre', met: 11.0, secPerRep: 0.5, timed: true, crossfit: true, aliases: ['jump rope'] },
  { name: 'Sac de frappe', group: 'Full body', equipment: 'Autre', met: 5.5, secPerRep: 1, timed: true, aliases: ['boxe', 'punching bag', 'heavy bag', 'sac de boxe'] },
  { name: 'Rameur', group: 'Full body', equipment: 'Machine', met: 7.3, secPerRep: 2, timed: true, crossfit: true, aliases: ['rowing machine', 'ergomètre'] },

  // CrossFit (les mouvements déjà présents plus haut portent aussi l'étiquette `crossfit`)
  { name: 'Power clean', group: 'Full body', equipment: 'Barre', met: VIG, secPerRep: 3, crossfit: true, advanced: true, aliases: ['clean', 'épaulé', 'épaulé debout'] },
  { name: 'Clean & jerk', group: 'Full body', equipment: 'Barre', met: VIG, secPerRep: 5, crossfit: true, advanced: true, aliases: ['clean and jerk', 'épaulé-jeté'] },
  { name: 'Power snatch', group: 'Full body', equipment: 'Barre', met: VIG, secPerRep: 3.5, crossfit: true, advanced: true, aliases: ['snatch', 'arraché', 'arraché debout'] },
  { name: 'Push press', group: 'Épaules', equipment: 'Barre', met: VIG, secPerRep: 2.5, crossfit: true, aliases: ['développé avec élan'] },
  { name: 'Push jerk', group: 'Épaules', equipment: 'Barre', met: VIG, secPerRep: 3, crossfit: true, advanced: true, aliases: ['jerk', 'jeté', 'power jerk'] },
  { name: 'Overhead squat', group: 'Jambes', equipment: 'Barre', met: HEAVY, secPerRep: 4, crossfit: true, advanced: true, aliases: ['ohs', 'squat bras tendus'] },
  { name: 'Sumo deadlift high pull', group: 'Full body', equipment: 'Kettlebell', met: VIG, secPerRep: 2.5, crossfit: true, aliases: ['sdhp', 'sumo high pull', 'tirage haut sumo'] },
  { name: 'Kettlebell snatch', group: 'Full body', equipment: 'Kettlebell', met: 9.8, secPerRep: 2.5, crossfit: true, advanced: true, aliases: ['arraché kettlebell'] },
  { name: 'Turkish get-up', group: 'Full body', equipment: 'Kettlebell', met: VIG, secPerRep: 20, crossfit: true, advanced: true, aliases: ['tgu', 'relevé turc'] },
  { name: 'Wall ball', group: 'Full body', equipment: 'Autre', met: CAL_V, secPerRep: 2.5, crossfit: true, aliases: ['wall ball shot', 'lancer de médecine-ball'] },
  { name: 'Medicine-ball slam', group: 'Full body', equipment: 'Autre', met: CAL_V, secPerRep: 2.5, crossfit: true, aliases: ['ball slam', 'slam ball'] },
  { name: 'Box jump', group: 'Full body', equipment: 'Autre', met: CAL_V, secPerRep: 2.5, crossfit: true, aliases: ['saut sur box', 'saut sur caisse'] },
  { name: 'Farmer’s walk', group: 'Full body', equipment: 'Haltères', met: VIG, secPerRep: 1, timed: true, crossfit: true, aliases: ['farmer walk', 'farmers walk', 'farmer carry', 'marche du fermier'] },
  { name: 'Sled push', group: 'Full body', equipment: 'Autre', met: CAL_V, secPerRep: 1, timed: true, crossfit: true, aliases: ['traîneau', 'poussée de traîneau', 'prowler'] },
  { name: 'Double unders', group: 'Full body', equipment: 'Autre', met: 11.0, secPerRep: 0.7, crossfit: true, advanced: true, aliases: ['double under', 'du', 'doubles sauts'] },
  { name: 'Assault bike', group: 'Full body', equipment: 'Machine', met: CAL_V, secPerRep: 1, timed: true, crossfit: true, aliases: ['air bike', 'echo bike', 'vélo à air'] },
  { name: 'SkiErg', group: 'Full body', equipment: 'Machine', met: 7.3, secPerRep: 1, timed: true, crossfit: true, aliases: ['ski erg', 'ski ergomètre'] },
  { name: 'Muscle-up', group: 'Dos', equipment: 'Poids du corps', met: CAL_V, secPerRep: 4, crossfit: true, advanced: true, aliases: ['ring muscle-up', 'bar muscle-up'] },
  { name: 'Montée de corde', group: 'Dos', equipment: 'Poids du corps', met: CAL_V, secPerRep: 12, crossfit: true, advanced: true, aliases: ['rope climb', 'grimper de corde'] },
  { name: 'Ring dips', group: 'Pectoraux', equipment: 'Poids du corps', met: BW, secPerRep: 3, crossfit: true, advanced: true, aliases: ['dips anneaux', 'dips aux anneaux'] },
  { name: 'Handstand push-up', group: 'Épaules', equipment: 'Poids du corps', met: CAL_V, secPerRep: 3, crossfit: true, advanced: true, aliases: ['hspu', 'pompes en équilibre'] },
  { name: 'Pistol squat', group: 'Jambes', equipment: 'Poids du corps', met: BW, secPerRep: 4, crossfit: true, advanced: true, aliases: ['pistol', 'squat une jambe'] },
  { name: 'Fentes marchées', group: 'Jambes', equipment: 'Poids du corps', met: BW, secPerRep: 2.5, crossfit: true, aliases: ['walking lunges'] },
  { name: 'Toes-to-bar', group: 'Abdos', equipment: 'Poids du corps', met: BW, secPerRep: 2.5, crossfit: true, advanced: true, aliases: ['ttb', 't2b', 'pieds à la barre'] },
  { name: 'Sit-ups', group: 'Abdos', equipment: 'Poids du corps', met: BW, secPerRep: 2.5, crossfit: true, aliases: ['abmat sit-up', 'relevés de buste'] },
  { name: 'V-ups', group: 'Abdos', equipment: 'Poids du corps', met: BW, secPerRep: 2.5, crossfit: true, aliases: ['jackknife', 'abdos portefeuille'] },
];

/** MET par défaut pour un exercice saisi librement et absent de la bibliothèque. */
export const DEFAULT_MET = W;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const INDEX = new Map<string, ExerciseDef>();
for (const e of EXERCISES) {
  INDEX.set(norm(e.name), e);
  for (const a of e.aliases ?? []) INDEX.set(norm(a), e);
}

/** Retrouve un exercice de la bibliothèque à partir d'un nom saisi (insensible aux accents/majuscules). */
export function findExercise(name: string): ExerciseDef | undefined {
  const n = norm(name);
  if (!n) return undefined;
  const exact = INDEX.get(n) ?? INDEX.get(n.replace(/s$/, '')) ?? INDEX.get(`${n}s`);
  return exact;
}

export function searchExercises(query: string, filter: ExerciseFilter | null): ExerciseDef[] {
  const q = norm(query);
  return EXERCISES.filter(
    (e) =>
      (!filter || (filter === 'CrossFit' ? !!e.crossfit : e.group === filter)) &&
      (!q || norm(e.name).includes(q) || (e.aliases ?? []).some((a) => norm(a).includes(q)))
  );
}

/* ----------------------------- Calcul calories ----------------------------- */

export interface CalorieParams {
  weightKg: number;
  /** Repos moyen entre séries (s), compté car les MET du Compendium incluent la récupération. */
  restSec: number;
}

export interface SetLike {
  exercise_name: string;
  reps: number | null;
  distance_km?: number | null;
  duration_minutes: number | null;
}

/**
 * Cardio saisi avec une distance (hors bibliothèque) : approximation classique du coût par km,
 * ≈ 1 kcal/kg/km en course, ≈ 0,5 en marche, ≈ 0,3 à vélo.
 */
function distanceKcal(name: string, km: number, weightKg: number): number | null {
  const n = norm(name);
  if (/course|run|footing|jog|trail/.test(n)) return weightKg * km;
  if (/marche|walk|rando/.test(n)) return weightKg * km * 0.5;
  if (/velo|bike|cycl/.test(n)) return weightKg * km * 0.3;
  if (/natation|nage|crawl/.test(n)) return weightKg * km * 3.5;
  return null;
}

/** MET approximatif d'un cardio saisi en minutes (hors bibliothèque), null si ce n'en est pas un. */
export function cardioMet(name: string): number | null {
  const n = norm(name);
  if (/^(course|footing|jogging|trail)/.test(n)) return 8;
  if (/^velo/.test(n)) return 6.8;
  if (/^(natation|nage|crawl)/.test(n)) return 6;
  return null;
}

/** kcal dépensées en `minutes` minutes à l'intensité `met`. */
export function kcalFor(met: number, weightKg: number, minutes: number): number {
  return (met * weightKg * minutes) / 60;
}

/** Estimation des kcal d'une série : (temps d'effort + repos) × MET × poids. */
export function estimateSetKcal(s: SetLike, p: CalorieParams): number {
  const def = findExercise(s.exercise_name);
  if (!def && s.distance_km && s.distance_km > 0) {
    const d = distanceKcal(s.exercise_name, s.distance_km, p.weightKg);
    if (d !== null) return d;
  }
  const met = def?.met ?? cardioMet(s.exercise_name) ?? DEFAULT_MET;
  let workSec = 0;
  if (s.duration_minutes && s.duration_minutes > 0) workSec = s.duration_minutes * 60;
  else if (s.reps && s.reps > 0) workSec = s.reps * (def?.secPerRep ?? 3);
  if (workSec === 0) return 0;
  // Pas de repos ajouté aux efforts longs (cardio continu, ex. course de 30 min).
  const rest = workSec >= 5 * 60 ? 0 : p.restSec;
  return kcalFor(met, p.weightKg, (workSec + rest) / 60);
}

export function estimateWorkoutKcal(sets: SetLike[], p: CalorieParams): number {
  return sets.reduce((acc, s) => acc + estimateSetKcal(s, p), 0);
}
