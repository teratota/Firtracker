import { Storage } from 'expo-sqlite/kv-store';

/** Type de mouvement joué par la mascotte. */
/** Type de mouvement joué par la mascotte. */
export type MascotMove = 'curl' | 'press' | 'swing' | 'pullup' | 'boxe' | 'course' | 'corde' | 'yoga' | 'hali';

export interface MascotDef {
  id: string;
  name: string;
  move: MascotMove;
  /** Contenu SVG (chargé à la demande). */
  svg?: () => string;
  /** Vignette PNG légère pour le sélecteur. */
  thumb?: number;
}

export const MASCOTS: MascotDef[] = [
  { id: 'tigre', name: 'Tigre', move: 'curl', svg: () => require('./svg/tigre').default, thumb: require('../../assets/mascots/tigre.png') },
  { id: 'panda', name: 'Panda', move: 'curl', svg: () => require('./svg/panda').default, thumb: require('../../assets/mascots/panda.png') },
  { id: 'koala', name: 'Koala', move: 'curl', svg: () => require('./svg/koala').default, thumb: require('../../assets/mascots/koala.png') },
  { id: 'chat', name: 'Chat', move: 'curl', svg: () => require('./svg/chat').default, thumb: require('../../assets/mascots/chat.png') },
  { id: 'rhinoceros', name: 'Rhinocéros', move: 'curl', svg: () => require('./svg/rhinoceros').default, thumb: require('../../assets/mascots/rhinoceros.png') },
  { id: 'crocodile', name: 'Crocodile', move: 'curl', svg: () => require('./svg/crocodile').default, thumb: require('../../assets/mascots/crocodile.png') },
  { id: 'requin', name: 'Requin', move: 'curl', svg: () => require('./svg/requin').default, thumb: require('../../assets/mascots/requin.png') },
  { id: 'panda_roux', name: 'Panda roux', move: 'press', svg: () => require('./svg/panda_roux').default, thumb: require('../../assets/mascots/panda_roux.png') },
  { id: 'loup', name: 'Loup', move: 'swing', svg: () => require('./svg/loup').default, thumb: require('../../assets/mascots/loup.png') },
  { id: 'raton_laveur', name: 'Raton laveur', move: 'swing', svg: () => require('./svg/raton_laveur').default, thumb: require('../../assets/mascots/raton_laveur.png') },
  { id: 'ours', name: 'Ours', move: 'pullup', svg: () => require('./svg/ours').default, thumb: require('../../assets/mascots/ours.png') },
  { id: 'singe', name: 'Singe', move: 'pullup', svg: () => require('./svg/singe').default, thumb: require('../../assets/mascots/singe.png') },
  { id: 'lapin', name: 'Lapin', move: 'boxe', svg: () => require('./svg/lapin').default, thumb: require('../../assets/mascots/lapin.png') },
  { id: 'lion', name: 'Lion', move: 'boxe', svg: () => require('./svg/lion').default, thumb: require('../../assets/mascots/lion.png') },
  { id: 'shiba', name: 'Shiba', move: 'course', svg: () => require('./svg/shiba_inu').default, thumb: require('../../assets/mascots/shiba_inu.png') },
  { id: 'renard', name: 'Renard', move: 'course', svg: () => require('./svg/renard').default, thumb: require('../../assets/mascots/renard.png') },
  { id: 'pingouin', name: 'Pingouin', move: 'course', svg: () => require('./svg/pingouin').default, thumb: require('../../assets/mascots/pingouin.png') },
  { id: 'hibou', name: 'Hibou', move: 'course', svg: () => require('./svg/hibou').default, thumb: require('../../assets/mascots/hibou.png') },
  { id: 'ecureuil', name: 'Écureuil', move: 'corde', svg: () => require('./svg/ecureuil').default, thumb: require('../../assets/mascots/ecureuil.png') },
  { id: 'grenouille', name: 'Grenouille', move: 'yoga', svg: () => require('./svg/grenouille').default, thumb: require('../../assets/mascots/grenouille.png') },
  { id: 'hali', name: 'Hali', move: 'hali' },
];

export const MOVE_LABEL: Record<MascotMove, string> = {
  curl: 'Haltères',
  press: 'Développé',
  swing: 'Kettlebell',
  pullup: 'Tractions',
  boxe: 'Boxe',
  course: 'Course',
  corde: 'Corde à sauter',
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
let sessionPick: MascotDef | null = null;

export function resolveMascot(pref = readMascotPref()): MascotDef {
  if (pref === RANDOM) {
    // Tirée une fois par ouverture de l'appli, parmi les mascottes débloquées.
    if (!sessionPick) {
      const pool = MASCOTS.filter((m) => isMascotUnlocked(m.id));
      sessionPick = pool[Math.floor(Math.random() * pool.length)] ?? MASCOTS[0];
    }
    return sessionPick;
  }
  return mascotById(pref);
}

/** Mascotte actuellement choisie (relue à chaque appel : suit les changements dans Réglages). */
export const currentMascot = () => resolveMascot();

// --- Mascottes à débloquer avec les badges ----------------------------------

/** Disponibles dès le départ ; les autres se débloquent une par badge gagné. */
export const FREE_MASCOTS = ['tigre', 'panda', 'chat', 'shiba', 'renard', 'lapin', 'ours', 'grenouille', 'hali'];
const LOCKED = MASCOTS.filter((m) => !FREE_MASCOTS.includes(m.id)).map((m) => m.id);

/** Nombre de badges nécessaires pour cette mascotte (0 = libre). */
export function badgesNeeded(id: string): number {
  const i = LOCKED.indexOf(id);
  return i === -1 ? 0 : i + 1;
}

function badgeCount(): number {
  try {
    return Number(Storage.getItemSync('fittracker.badges.count') ?? 0) || 0;
  } catch {
    return 0;
  }
}

/** La mascotte déjà choisie reste toujours disponible. */
export function isMascotUnlocked(id: string, count = badgeCount()): boolean {
  if (id === readMascotPref()) return true;
  return badgesNeeded(id) <= count;
}
