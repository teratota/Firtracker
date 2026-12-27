import { Storage } from 'expo-sqlite/kv-store';

/**
 * Inventaire du matériel de sport à la maison.
 * Sert au générateur de séances (« Mon matériel »), au coach IA et aux charges proposées.
 */

export type GymItemId =
  | 'halteres'
  | 'barre'
  | 'kettlebell'
  | 'banc'
  | 'banc_incline'
  | 'rack'
  | 'barre_traction'
  | 'dips'
  | 'poulie'
  | 'elastiques'
  | 'roulette'
  | 'corde'
  | 'gilet'
  | 'battle_rope'
  | 'trx'
  | 'swiss_ball'
  | 'medecine_ball'
  | 'step'
  | 'tapis'
  | 'rameur'
  | 'velo'
  | 'tapis_course'
  | 'velo_elliptique'
  | 'presse';

export interface GymItemDef {
  id: GymItemId;
  label: string;
  emoji: string;
  group: 'Poids libres' | 'Bancs & supports' | 'Accessoires' | 'Cardio' | 'Machines';
  /** Poids max réglable (haltères, barre, kettlebell). */
  weighted?: boolean;
  hint?: string;
}

export const GYM_ITEMS: GymItemDef[] = [
  { id: 'halteres', label: 'Haltères', emoji: '🏋️', group: 'Poids libres', weighted: true, hint: 'Charge max par haltère' },
  { id: 'barre', label: 'Barre + disques', emoji: '🏋️‍♂️', group: 'Poids libres', weighted: true, hint: 'Charge totale max' },
  { id: 'kettlebell', label: 'Kettlebell', emoji: '🔔', group: 'Poids libres', weighted: true, hint: 'La plus lourde' },
  { id: 'gilet', label: 'Gilet lesté', emoji: '🦺', group: 'Poids libres', weighted: true },
  { id: 'medecine_ball', label: 'Médecine-ball', emoji: '⚽', group: 'Poids libres' },
  { id: 'banc', label: 'Banc plat', emoji: '🛋️', group: 'Bancs & supports' },
  { id: 'banc_incline', label: 'Banc inclinable', emoji: '📐', group: 'Bancs & supports' },
  { id: 'rack', label: 'Rack / cage à squat', emoji: '🏗️', group: 'Bancs & supports' },
  { id: 'barre_traction', label: 'Barre de traction', emoji: '🚪', group: 'Bancs & supports' },
  { id: 'dips', label: 'Barres parallèles (dips)', emoji: '🤸', group: 'Bancs & supports' },
  { id: 'step', label: 'Step / box', emoji: '📦', group: 'Bancs & supports' },
  { id: 'elastiques', label: 'Élastiques', emoji: '🪢', group: 'Accessoires' },
  { id: 'trx', label: 'Sangles TRX', emoji: '🧗', group: 'Accessoires' },
  { id: 'roulette', label: 'Roulette abdos', emoji: '🛞', group: 'Accessoires' },
  { id: 'corde', label: 'Corde à sauter', emoji: '🪀', group: 'Accessoires' },
  { id: 'battle_rope', label: 'Battle rope', emoji: '〰️', group: 'Accessoires' },
  { id: 'swiss_ball', label: 'Swiss ball', emoji: '🔵', group: 'Accessoires' },
  { id: 'tapis', label: 'Tapis de sol', emoji: '🧘', group: 'Accessoires' },
  { id: 'rameur', label: 'Rameur', emoji: '🚣', group: 'Cardio' },
  { id: 'velo', label: "Vélo d'appartement", emoji: '🚲', group: 'Cardio' },
  { id: 'tapis_course', label: 'Tapis de course', emoji: '🏃', group: 'Cardio' },
  { id: 'velo_elliptique', label: 'Vélo elliptique', emoji: '🌀', group: 'Cardio' },
  { id: 'poulie', label: 'Poulie / station', emoji: '🎛️', group: 'Machines' },
  { id: 'presse', label: 'Presse à cuisses', emoji: '🦵', group: 'Machines' },
];

export interface HomeGym {
  items: Partial<Record<GymItemId, { maxKg?: number | null }>>;
}

const KEY = 'fittracker.homegym';

export function readHomeGym(): HomeGym {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? { items: {}, ...JSON.parse(raw) } : { items: {} };
  } catch {
    return { items: {} };
  }
}

export function saveHomeGym(g: HomeGym) {
  try {
    Storage.setItemSync(KEY, JSON.stringify(g));
  } catch {
    /* non critique */
  }
}

export const owns = (g: HomeGym, id: GymItemId) => !!g.items[id];
export const maxKg = (g: HomeGym, id: GymItemId) => g.items[id]?.maxKg ?? null;

/**
 * Matériel nécessaire par exercice : liste d'alternatives (une suffit), chacune étant
 * un ensemble d'éléments requis. [] = faisable sans matériel. null = salle uniquement.
 */
const NEEDS: Record<string, GymItemId[][] | null> = {
  'Développé couché': [['barre', 'banc']],
  'Développé incliné': [['barre', 'banc_incline']],
  'Développé couché haltères': [['halteres', 'banc'], ['halteres', 'banc_incline']],
  'Écarté haltères': [['halteres', 'banc'], ['halteres', 'banc_incline']],
  'Écarté à la poulie': [['poulie']],
  'Pec deck': null,
  Pompes: [[]],
  'Pompes lestées': [['gilet']],
  Dips: [['dips']],
  Tractions: [['barre_traction']],
  'Tirage vertical': [['poulie']],
  'Tirage horizontal': [['poulie'], ['elastiques']],
  'Rowing barre': [['barre']],
  'Rowing haltère': [['halteres']],
  'Soulevé de terre': [['barre']],
  'Pull-over': [['halteres', 'banc'], ['halteres', 'banc_incline']],
  'Extensions lombaires': [[]],
  'Développé militaire': [['barre']],
  'Développé épaules haltères': [['halteres']],
  'Élévations latérales': [['halteres'], ['elastiques']],
  'Élévations frontales': [['halteres']],
  Oiseau: [['halteres'], ['elastiques']],
  'Face pull': [['poulie'], ['elastiques']],
  Shrug: [['halteres'], ['barre']],
  'Curl haltères': [['halteres']],
  'Curl barre': [['barre']],
  'Curl marteau': [['halteres']],
  'Curl pupitre': null,
  'Extensions triceps poulie': [['poulie'], ['elastiques']],
  'Barre au front': [['barre', 'banc'], ['halteres', 'banc']],
  'Extension triceps haltère': [['halteres']],
  'Dips banc': [[]],
  Squats: [['barre', 'rack']],
  'Front squat': [['barre', 'rack']],
  'Squat goblet': [['halteres'], ['kettlebell']],
  'Presse à cuisses': [['presse']],
  Fentes: [[]],
  'Squat bulgare': [[]],
  'Leg extension': null,
  'Leg curl': [['swiss_ball']],
  'Soulevé de terre roumain': [['barre'], ['halteres'], ['kettlebell']],
  'Mollets debout': [[]],
  'Squats poids du corps': [[]],
  'Hip thrust': [['barre', 'banc'], ['halteres', 'banc']],
  'Pont fessier': [[]],
  'Abduction machine': [['elastiques']],
  'Kickback poulie': [['poulie'], ['elastiques']],
  Crunchs: [[]],
  Gainage: [[]],
  'Gainage latéral': [[]],
  'Relevés de jambes': [[]],
  'Russian twist': [[]],
  'Roulette abdos': [['roulette']],
  'Mountain climbers': [[]],
  Burpees: [[]],
  'Jumping jacks': [[]],
  'Kettlebell swing': [['kettlebell'], ['halteres']],
  Thruster: [['barre'], ['halteres']],
  'Battle ropes': [['battle_rope']],
  'Corde à sauter': [['corde']],
  Rameur: [['rameur']],
  'Power clean': [['barre']],
  'Clean & jerk': [['barre']],
  'Power snatch': [['barre']],
  'Push press': [['barre']],
  'Push jerk': [['barre']],
  'Overhead squat': [['barre']],
  'Sumo deadlift high pull': [['kettlebell'], ['barre']],
  'Kettlebell snatch': [['kettlebell']],
  'Turkish get-up': [['kettlebell'], ['halteres']],
  'Wall ball': [['medecine_ball']],
  'Medicine-ball slam': [['medecine_ball']],
  'Box jump': [['step']],
  'Farmer’s walk': [['halteres'], ['kettlebell']],
  'Sled push': null,
  'Double unders': [['corde']],
  'Assault bike': null,
  SkiErg: null,
  'Muscle-up': [['barre_traction']],
  'Montée de corde': null,
  'Ring dips': null,
  'Handstand push-up': [[]],
  'Pistol squat': [[]],
  'Fentes marchées': [[]],
  'Toes-to-bar': [['barre_traction']],
  'Sit-ups': [[]],
  'V-ups': [[]],
};

/** L'exercice est-il faisable avec ce matériel ? (exercice inconnu → oui s'il ne demande rien de spécial) */
export function canDo(name: string, g: HomeGym): boolean {
  const need = NEEDS[name];
  if (need === null) return false;
  if (need === undefined) return true;
  return need.some((alt) => alt.every((id) => owns(g, id)));
}

/** Charge plafonnée par le matériel (haltères, kettlebell, barre). */
export function capWeight(name: string, kg: number | null, g: HomeGym): number | null {
  if (kg === null) return null;
  const need = NEEDS[name];
  if (!need) return kg;
  const alt = need.find((a) => a.every((id) => owns(g, id)));
  const item = alt?.find((id) => GYM_ITEMS.find((x) => x.id === id)?.weighted);
  const max = item ? maxKg(g, item) : null;
  return max ? Math.min(kg, max) : kg;
}

/** Résumé lisible pour le coach IA. */
export function homeGymSummary(g: HomeGym = readHomeGym()): string | null {
  const list = GYM_ITEMS.filter((i) => owns(g, i.id)).map((i) => {
    const kg = maxKg(g, i.id);
    return kg ? `${i.label} (jusqu'à ${kg} kg)` : i.label;
  });
  return list.length ? list.join(', ') : null;
}

export function homeExerciseCount(g: HomeGym, names: string[]): number {
  return names.filter((n) => canDo(n, g)).length;
}
