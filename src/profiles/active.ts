import { Storage } from 'expo-sqlite/kv-store';

/**
 * Profil actif (lecture synchrone, sans dépendance vers la base) : chaque profil a sa propre base
 * SQLite ; le profil principal garde « fittracker.db » pour rester compatible avec les anciennes versions.
 */

export const ACTIVE_KEY = 'profiles.active';
export const MAIN_PROFILE = 'main';

export function activeProfileId(): string {
  try {
    return Storage.getItemSync(ACTIVE_KEY) || MAIN_PROFILE;
  } catch {
    return MAIN_PROFILE;
  }
}

export const dbNameFor = (id: string) => (id === MAIN_PROFILE ? 'fittracker.db' : `fittracker-${id}.db`);

/** Health Connect et la montre appartiennent au propriétaire du téléphone : profil principal uniquement. */
export const isMainProfile = () => activeProfileId() === MAIN_PROFILE;
