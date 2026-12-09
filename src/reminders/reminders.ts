import { Storage } from 'expo-sqlite/kv-store';
import { getDb, onNutritionLogged } from '../db/database';
import { cancelTag, ensureChannel, ensureNotifyPermission, scheduleAt, scheduleDaily, scheduleWeekly } from '../notify';
import { isoDaysAgo } from '../utils/format';

/**
 * Rappels configurables (notifications locales) : pesée, séance, repas non saisi, photo de progression.
 * Le rappel « repas non saisi » est programmé jour par jour sur 7 jours et sauté quand le repas est déjà noté.
 */

export interface Clock {
  h: number;
  m: number;
}

export interface ReminderPrefs {
  weigh: { on: boolean; at: Clock };
  /** Jours de séance : 1 = lundi … 7 = dimanche. */
  workout: { on: boolean; days: number[]; at: Clock };
  meals: { on: boolean; lunch: Clock; dinner: Clock };
  photo: { on: boolean; day: number; at: Clock };
}

export const DEFAULT_REMINDERS: ReminderPrefs = {
  weigh: { on: false, at: { h: 7, m: 30 } },
  workout: { on: false, days: [1, 3, 5], at: { h: 18, m: 0 } },
  meals: { on: false, lunch: { h: 14, m: 0 }, dinner: { h: 21, m: 0 } },
  photo: { on: false, day: 7, at: { h: 10, m: 0 } },
};

const KEY = 'fittracker.reminders';
const CHANNEL = 'rappels';
const TAGS = { weigh: 'fittracker-pesee', workout: 'fittracker-seance', meals: 'fittracker-repas', photo: 'fittracker-photo' } as const;

export const DAY_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
/** Lundi = 1 (appli) → 2 (expo-notifications, où 1 = dimanche). */
const toExpoWeekday = (d: number) => (d % 7) + 1;

export async function readReminders(): Promise<ReminderPrefs> {
  try {
    const raw = await Storage.getItem(KEY);
    if (!raw) return DEFAULT_REMINDERS;
    const p = JSON.parse(raw);
    return {
      weigh: { ...DEFAULT_REMINDERS.weigh, ...p.weigh },
      workout: { ...DEFAULT_REMINDERS.workout, ...p.workout },
      meals: { ...DEFAULT_REMINDERS.meals, ...p.meals },
      photo: { ...DEFAULT_REMINDERS.photo, ...p.photo },
    };
  } catch {
    return DEFAULT_REMINDERS;
  }
}

/** Enregistre et reprogramme ; retourne false si les notifications sont refusées. */
export async function saveReminders(p: ReminderPrefs): Promise<boolean> {
  await Storage.setItem(KEY, JSON.stringify(p));
  return applyReminders(p);
}

export async function applyReminders(p: ReminderPrefs): Promise<boolean> {
  const any = p.weigh.on || p.workout.on || p.meals.on || p.photo.on;
  await Promise.all(Object.values(TAGS).map((t) => cancelTag(t)));
  if (!any) return true;
  if (!(await ensureNotifyPermission())) return false;
  await ensureChannel(CHANNEL, 'Rappels');
  if (p.weigh.on) {
    await scheduleDaily(TAGS.weigh, CHANNEL, p.weigh.at.h, p.weigh.at.m, '⚖️ Pesée du matin', 'Monte sur la balance avant le petit-déj : la tendance n’en sera que plus juste.');
  }
  if (p.workout.on) {
    for (const d of p.workout.days) {
      await scheduleWeekly(TAGS.workout, CHANNEL, toExpoWeekday(d), p.workout.at.h, p.workout.at.m, '🏋️ C’est l’heure de la séance', 'Ta séance du jour t’attend dans FitTracker.');
    }
  }
  if (p.photo.on) {
    await scheduleWeekly(TAGS.photo, CHANNEL, toExpoWeekday(p.photo.day), p.photo.at.h, p.photo.at.m, '📸 Photo de progression', 'Même pose, même lumière : une photo par semaine pour voir le chemin parcouru.');
  }
  if (p.meals.on) await scheduleMeals(p);
  return true;
}

/** Programme les rappels de repas des 7 prochains jours, sauf ceux déjà notés aujourd'hui. */
async function scheduleMeals(p: ReminderPrefs) {
  await cancelTag(TAGS.meals);
  if (!p.meals.on) return;
  const db = await getDb();
  const today = isoDaysAgo(0);
  const rows = await db.getAllAsync<{ meal_type: string }>('SELECT DISTINCT meal_type FROM nutrition_logs WHERE date = ?', [today]);
  const types = new Set(rows.map((r) => r.meal_type));
  const lunchDone = types.has('Déjeuner');
  const dinnerDone = types.has('Dîner');
  const now = new Date();
  for (let i = 0; i < 7; i++) {
    const at = (c: Clock) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, c.h, c.m);
    if (!(i === 0 && lunchDone)) {
      await scheduleAt(TAGS.meals, CHANNEL, at(p.meals.lunch), '🍽️ Repas de midi non noté', 'Note ton déjeuner maintenant, tant que tu t’en souviens.');
    }
    if (!(i === 0 && dinnerDone)) {
      await scheduleAt(TAGS.meals, CHANNEL, at(p.meals.dinner), '🍽️ Dîner non noté', 'Il manque ton dîner dans le journal du jour.');
    }
  }
}

let started = false;
/** Au démarrage : reprogramme (fenêtre glissante des repas) et suit les saisies du journal. */
export async function initReminders() {
  if (started) return;
  started = true;
  const p = await readReminders();
  if (p.meals.on) await scheduleMeals(p).catch(() => undefined);
  onNutritionLogged((date) => {
    if (date !== isoDaysAgo(0)) return;
    readReminders()
      .then((cur) => (cur.meals.on ? scheduleMeals(cur) : undefined))
      .catch(() => undefined);
  });
}

export const clockLabel = (c: Clock) => `${c.h < 10 ? '0' : ''}${c.h}:${c.m < 10 ? '0' : ''}${c.m}`;
export const shiftClock = (c: Clock, deltaMin: number): Clock => {
  const t = (((c.h * 60 + c.m + deltaMin) % 1440) + 1440) % 1440;
  return { h: Math.floor(t / 60), m: t % 60 };
};
