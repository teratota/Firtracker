import { DeviceEventEmitter } from 'react-native';
import { Storage } from 'expo-sqlite/kv-store';
import * as SQLite from 'expo-sqlite';
import * as Notifications from 'expo-notifications';
import { initDatabase, switchDatabase } from '../db/database';
import { ACTIVE_KEY, activeProfileId, dbNameFor, MAIN_PROFILE } from './active';
import { applyReminders, readReminders } from '../reminders/reminders';
import { applySupplementReminders } from '../supplements/supplements';
import { applyWaterReminders, readWaterPrefs } from '../water/water';
import { readSleepPrefs } from '../sleep/sleep';
import { applyBedtimeReminder } from '../sleep/reminder';

/**
 * Profils multiples sur le même téléphone (conjoint, enfant…).
 * Chaque profil a sa base SQLite et ses propres réglages « fittracker.* » ; l'apparence,
 * l'IA et la sauvegarde automatique restent communes. Health Connect et la montre ne
 * servent que le profil principal.
 */

export interface Profile {
  id: string;
  name: string;
  emoji: string;
}

const REGISTRY_KEY = 'profiles.list';
const snapKey = (id: string) => `profiles.kv.${id}`;
export const PROFILE_CHANGED = 'fittracker-profile-changed';

/** Réglages communs à tous les profils (non échangés). */
const GLOBAL_KEYS = new Set([
  'fittracker.theme',
  'fittracker.splash',
  'fittracker.mascot',
  'fittracker.ai.provider',
  'fittracker.claude.model',
  'fittracker.gemini.model',
  'fittracker.backup.autoDir',
  'fittracker.backup.autoLast',
  'fittracker.run.state',
]);

export const PROFILE_EMOJIS = ['🙂', '💪', '🏃', '🧘', '👩', '👨', '👧', '👦', '🦸', '🐻'];

export async function getProfiles(): Promise<Profile[]> {
  try {
    const raw = await Storage.getItem(REGISTRY_KEY);
    const list: Profile[] = raw ? JSON.parse(raw) : [];
    if (!list.some((p) => p.id === MAIN_PROFILE)) list.unshift({ id: MAIN_PROFILE, name: 'Moi', emoji: '🙂' });
    return list;
  } catch {
    return [{ id: MAIN_PROFILE, name: 'Moi', emoji: '🙂' }];
  }
}

async function saveProfiles(list: Profile[]) {
  await Storage.setItem(REGISTRY_KEY, JSON.stringify(list));
}

export async function activeProfile(): Promise<Profile> {
  const id = activeProfileId();
  return (await getProfiles()).find((p) => p.id === id) ?? { id: MAIN_PROFILE, name: 'Moi', emoji: '🙂' };
}

export async function addProfile(name: string, emoji: string): Promise<Profile> {
  const p: Profile = { id: `p${Date.now().toString(36)}`, name: name.trim(), emoji };
  await saveProfiles([...(await getProfiles()), p]);
  return p;
}

export async function renameProfile(id: string, name: string, emoji: string) {
  await saveProfiles((await getProfiles()).map((p) => (p.id === id ? { ...p, name: name.trim(), emoji } : p)));
}

/** Supprime un profil (ni le principal, ni l'actif) avec sa base et ses réglages. */
export async function deleteProfile(id: string) {
  if (id === MAIN_PROFILE || id === activeProfileId()) throw new Error('Ce profil ne peut pas être supprimé.');
  await saveProfiles((await getProfiles()).filter((p) => p.id !== id));
  await Storage.removeItem(snapKey(id));
  try {
    await SQLite.deleteDatabaseAsync(dbNameFor(id));
  } catch {
    // base jamais créée
  }
}

const isProfileKey = (k: string) => k.startsWith('fittracker.') && !GLOBAL_KEYS.has(k);

/** Passe sur un autre profil : réglages échangés, base changée, rappels reprogrammés. */
export async function switchProfile(id: string): Promise<void> {
  const from = activeProfileId();
  if (id === from) return;
  // 1. Met de côté les réglages du profil actuel.
  const keys = (await Storage.getAllKeys()).filter(isProfileKey);
  const snap: Record<string, string> = {};
  for (const k of keys) {
    const v = await Storage.getItem(k);
    if (v !== null) snap[k] = v;
  }
  await Storage.setItem(snapKey(from), JSON.stringify(snap));
  for (const k of keys) await Storage.removeItem(k);
  // 2. Restaure ceux du profil choisi.
  try {
    const raw = await Storage.getItem(snapKey(id));
    const next: Record<string, string> = raw ? JSON.parse(raw) : {};
    for (const [k, v] of Object.entries(next)) if (isProfileKey(k)) await Storage.setItem(k, v);
  } catch {
    // profil neuf : réglages par défaut
  }
  // 3. Change de base.
  Storage.setItemSync(ACTIVE_KEY, id);
  await switchDatabase(dbNameFor(id));
  await initDatabase();
  // 4. Les rappels de l'ancien profil sont remplacés par ceux du nouveau.
  await rescheduleAllReminders().catch(() => undefined);
  DeviceEventEmitter.emit(PROFILE_CHANGED, id);
}

async function rescheduleAllReminders() {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const r = await readReminders();
  if (r.weigh.on || r.workout.on || r.meals.on || r.photo.on) await applyReminders(r);
  await applySupplementReminders();
  const wp = await readWaterPrefs();
  if (wp.reminders) await applyWaterReminders(wp);
  const sp = await readSleepPrefs();
  if (sp.reminder) await applyBedtimeReminder(sp);
}
