import { readRecords } from 'react-native-health-connect';
import { Storage } from 'expo-sqlite/kv-store';
import { getDb, getSettings, getTrainingMinutes } from '../db/database';
import { ensureClient, getGrantedReadTypes } from '../health/steps';
import { cancelTag, ensureChannel, ensureNotifyPermission, scheduleDaily } from '../notify';

/** Hydratation : verres notés dans l'appli + eau notée dans Samsung Health (via Health Connect). */

export interface WaterPrefs {
  glassMl: number;
  reminders: boolean;
}

const PREFS_KEY = 'fittracker.water.prefs';
const DEFAULT: WaterPrefs = { glassMl: 250, reminders: false };
const TAG = 'fittracker-eau';
const APP_PACKAGE = 'com.fittracker.app';

export async function readWaterPrefs(): Promise<WaterPrefs> {
  try {
    const raw = await Storage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT, ...JSON.parse(raw) } : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

export async function saveWaterPrefs(p: WaterPrefs): Promise<boolean> {
  await Storage.setItem(PREFS_KEY, JSON.stringify(p));
  return applyWaterReminders(p);
}

export async function addWater(date: string, ml: number) {
  const db = await getDb();
  await db.runAsync('INSERT INTO water_logs (date, ml, at) VALUES (?, ?, ?)', [date, ml, new Date().toISOString()]);
}

export async function undoWater(date: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM water_logs WHERE id = (SELECT id FROM water_logs WHERE date = ? ORDER BY id DESC LIMIT 1)', [date]);
}

export async function getWaterByDate(from: string, to: string): Promise<Record<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ date: string; ml: number }>(
    'SELECT date, SUM(ml) AS ml FROM water_logs WHERE date >= ? AND date <= ? GROUP BY date',
    [from, to]
  );
  const out: Record<string, number> = {};
  for (const r of rows) out[r.date] = r.ml;
  return out;
}

/** Eau notée dans d'autres applis (Samsung Health…) ce jour-là, en ml. */
async function healthWater(date: string): Promise<number> {
  try {
    if ((await ensureClient()) !== 'ok') return 0;
    if (!(await getGrantedReadTypes()).has('Hydration')) return 0;
    const [y, m, d] = date.split('-').map(Number);
    const start = new Date(y, m - 1, d);
    const end = new Date(y, m - 1, d + 1);
    const res: any = await readRecords('Hydration', {
      timeRangeFilter: { operator: 'between', startTime: start.toISOString(), endTime: end.toISOString() },
    });
    let ml = 0;
    for (const r of res.records ?? []) {
      if (r.metadata?.dataOrigin === APP_PACKAGE) continue;
      ml += r.volume?.inMilliliters ?? (r.volume?.inLiters ?? 0) * 1000;
    }
    return Math.round(ml);
  } catch {
    return 0;
  }
}

/**
 * Objectif du jour : 35 ml par kg, + 500 ml par heure d'entraînement, arrondi au verre (250 ml).
 */
export async function waterGoal(date: string): Promise<{ goal: number; trainingMin: number }> {
  const s = await getSettings();
  const training = (await getTrainingMinutes(date, date))[date] ?? 0;
  const raw = s.body_weight_kg * 35 + (training / 60) * 500;
  return { goal: Math.max(1500, Math.round(raw / 250) * 250), trainingMin: Math.round(training) };
}

export interface WaterDay {
  date: string;
  appMl: number;
  healthMl: number;
  total: number;
  goal: number;
  trainingMin: number;
}

export async function loadWaterDay(date: string): Promise<WaterDay> {
  const [app, health, g] = await Promise.all([getWaterByDate(date, date), healthWater(date), waterGoal(date)]);
  const appMl = app[date] ?? 0;
  return { date, appMl, healthMl: health, total: appMl + health, goal: g.goal, trainingMin: g.trainingMin };
}

const REMINDER_HOURS = [10, 12, 14, 16, 18, 20];
const LINES = [
  'Un grand verre d’eau maintenant ? 💧',
  'Petite pause hydratation 💧',
  'Ta mascotte a soif… et toi ? 💧',
  'Pense à boire, surtout si tu t’entraînes aujourd’hui 💧',
  'Encore un verre pour atteindre ton objectif 💧',
  'Dernier rappel de la journée : un verre d’eau ? 💧',
];

/** Rappels toutes les 2 h de 10 h à 20 h. */
export async function applyWaterReminders(p: WaterPrefs): Promise<boolean> {
  try {
    await cancelTag(TAG);
    if (!p.reminders) return true;
    if (!(await ensureNotifyPermission())) return false;
    await ensureChannel('eau', 'Rappels hydratation');
    for (let i = 0; i < REMINDER_HOURS.length; i++) {
      await scheduleDaily(TAG, 'eau', REMINDER_HOURS[i], 0, 'Hydratation', LINES[i]);
    }
    return true;
  } catch {
    return false;
  }
}
