import { Storage } from 'expo-sqlite/kv-store';

/** Type de mouvement joué par la mascotte. */
export type MascotMove = 'curl' | 'pullup' | 'boxe' | 'course' | 'yoga' | 'hali';

export interface MascotDef {
  id: string;
  name: string;
  move: MascotMove;
  /** Contenu SVG (chargé à la demande). */
  svg?: () => string;
}

export const MASCOTS: MascotDef[] = [
  { id: 'tigre', name: 'Tigre', move: 'curl', svg: () => require('./svg/tigre').default },
  { id: 'panda', name: 'Panda', move: 'curl', svg: () => require('./svg/panda').default },
  { id: 'koala', name: 'Koala', move: 'curl', svg: () => require('./svg/koala').default },
  { id: 'ours', name: 'Ours', move: 'pullup', svg: () => require('./svg/ours').default },
  { id: 'singe', name: 'Singe', move: 'pullup', svg: () => require('./svg/singe').default },
  { id: 'lapin', name: 'Lapin', move: 'boxe', svg: () => require('./svg/lapin').default },
  { id: 'lion', name: 'Lion', move: 'boxe', svg: () => require('./svg/lion').default },
  { id: 'shiba', name: 'Shiba', move: 'course', svg: () => require('./svg/shiba_inu').default },
  { id: 'renard', name: 'Renard', move: 'course', svg: () => require('./svg/renard').default },
  { id: 'grenouille', name: 'Grenouille', move: 'yoga', svg: () => require('./svg/grenouille').default },
  { id: 'hali', name: 'Hali', move: 'hali' },
];

export const MOVE_LABEL: Record<MascotMove, string> = {
  curl: 'Haltères',
  pullup: 'Tractions',
  boxe: 'Boxe',
  course: 'Course',
  yoga: 'Yoga',
  hali: 'Développé',
};

const KEY = 'fittracker.mascot';
export const RANDOM = 'aleatoire';
export const DEFAULT_MASCOT = 'tigre';

/** Préférence brute : un id de mascotte ou « aleatoire ». */
export function readMascotPref(): string {
  try {
    return Storage.getItemSync(KEY) || DEFAULT_MASCOT;
  } catch {
    return DEFAULT_MASCOT;
  }
}

export function saveMascotPref(id: string) {
  try {
    Storage.setItemSync(KEY, id);
  } catch {
    // préférence non critique
  }
}

export function mascotById(id: string): MascotDef {
  return MASCOTS.find((m) => m.id === id) ?? MASCOTS[0];
}

/** Mascotte à afficher au démarrage (tirage si « aléatoire »). */
export function resolveMascot(pref = readMascotPref()): MascotDef {
  if (pref === RANDOM) return MASCOTS[Math.floor(Math.random() * MASCOTS.length)];
  return mascotById(pref);
}
