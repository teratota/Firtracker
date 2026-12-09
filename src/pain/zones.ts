import { musclesFor } from '../data/muscles';
import type { Muscle } from '../data/muscles';

/** Journal des douleurs : zones, muscles concernés et exercices à éviter. Sans dépendance native. */

export type PainZone =
  | 'nuque'
  | 'epaule'
  | 'coude'
  | 'poignet'
  | 'haut_dos'
  | 'bas_dos'
  | 'hanche'
  | 'genou'
  | 'cheville'
  | 'pectoraux'
  | 'abdos'
  | 'cuisse_avant'
  | 'cuisse_arriere'
  | 'mollet';

export const ZONES: { id: PainZone; label: string; emoji: string; muscles: Muscle[] }[] = [
  { id: 'nuque', label: 'Nuque', emoji: '🦒', muscles: ['trapezes'] },
  { id: 'epaule', label: 'Épaule', emoji: '💪', muscles: ['epaules'] },
  { id: 'coude', label: 'Coude', emoji: '🦾', muscles: ['biceps', 'triceps'] },
  { id: 'poignet', label: 'Poignet', emoji: '✋', muscles: ['avantbras'] },
  { id: 'pectoraux', label: 'Pectoraux', emoji: '🫁', muscles: ['pectoraux'] },
  { id: 'haut_dos', label: 'Haut du dos', emoji: '🔙', muscles: ['dorsaux', 'trapezes'] },
  { id: 'bas_dos', label: 'Bas du dos', emoji: '🔻', muscles: ['lombaires'] },
  { id: 'abdos', label: 'Abdos', emoji: '🎯', muscles: ['abdos', 'obliques'] },
  { id: 'hanche', label: 'Hanche', emoji: '🦴', muscles: ['fessiers', 'adducteurs'] },
  { id: 'cuisse_avant', label: 'Avant de la cuisse', emoji: '🦵', muscles: ['quadriceps'] },
  { id: 'cuisse_arriere', label: 'Arrière de la cuisse', emoji: '🦵', muscles: ['ischios'] },
  { id: 'genou', label: 'Genou', emoji: '🦿', muscles: ['quadriceps'] },
  { id: 'mollet', label: 'Mollet', emoji: '🦶', muscles: ['mollets'] },
  { id: 'cheville', label: 'Cheville', emoji: '🦶', muscles: ['mollets'] },
];

export const LEVELS = [
  { v: 1, label: 'Gêne', hint: 'On évite les exercices qui la travaillent en premier' },
  { v: 2, label: 'Douleur', hint: 'On évite aussi ceux qui la sollicitent un peu' },
  { v: 3, label: 'Forte', hint: 'Repos de la zone, voir un professionnel si ça dure' },
] as const;

export interface Pain {
  id: string;
  zone: PainZone;
  level: 1 | 2 | 3;
  since: string;
  healed: string | null;
  note: string | null;
}

export const zoneOf = (z: PainZone) => ZONES.find((x) => x.id === z)!;

/** Douleur active qui interdit cet exercice (null si l'exercice est sans risque). */
export function riskFor(exercise: string, pains: Pain[]): Pain | null {
  const { primary, secondary } = musclesFor(exercise);
  for (const p of pains) {
    if (p.healed) continue;
    const ms = zoneOf(p.zone).muscles;
    if (primary.some((m) => ms.includes(m))) return p;
    if (p.level >= 2 && secondary.some((m) => ms.includes(m))) return p;
  }
  return null;
}

/** Niveaux pour la silhouette (zones douloureuses en couleur). */
export function painLevels(pains: Pain[]): Partial<Record<Muscle, number>> {
  const lv: Partial<Record<Muscle, number>> = {};
  for (const p of pains) {
    if (p.healed) continue;
    for (const m of zoneOf(p.zone).muscles) lv[m] = Math.max(lv[m] ?? 0, p.level / 3);
  }
  return lv;
}
