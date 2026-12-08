import { getDb } from '../db/database';
import { cancelTag, ensureChannel, ensureNotifyPermission, scheduleAt } from '../notify';

/** Jeûne intermittent : une ligne par jeûne (en cours si end_time est nul). */

export interface Fast {
  id: number;
  start_time: string;
  end_time: string | null;
  target_h: number;
}

export const PRESETS = [
  { h: 12, label: '12:12', desc: 'Découverte' },
  { h: 14, label: '14:10', desc: 'Doux' },
  { h: 16, label: '16:8', desc: 'Classique' },
  { h: 18, label: '18:6', desc: 'Avancé' },
  { h: 20, label: '20:4', desc: 'Guerrier' },
];

/** Repères indicatifs : ils varient beaucoup selon les personnes et le dernier repas. */
export const STAGES = [
  { h: 0, emoji: '🍽️', label: 'Digestion du dernier repas' },
  { h: 4, emoji: '📉', label: 'Glycémie qui se stabilise' },
  { h: 12, emoji: '🔥', label: 'Le corps puise davantage dans les graisses' },
  { h: 16, emoji: '✨', label: 'Objectif 16:8 atteint' },
  { h: 18, emoji: '🧘', label: 'Jeûne long : hydrate-toi bien' },
];

const TAG = 'fittracker-jeune';

export async function currentFast(): Promise<Fast | null> {
  const db = await getDb();
  return (await db.getFirstAsync<Fast>('SELECT * FROM fasts WHERE end_time IS NULL ORDER BY id DESC LIMIT 1')) ?? null;
}

export async function fastHistory(limit = 30): Promise<Fast[]> {
  const db = await getDb();
  return db.getAllAsync<Fast>('SELECT * FROM fasts WHERE end_time IS NOT NULL ORDER BY start_time DESC LIMIT ?', [limit]);
}

/** Démarre un jeûne ; `start` permet de dire « j'ai fini de manger il y a 1 h ». */
export async function startFast(targetH: number, start = new Date()): Promise<Fast> {
  const db = await getDb();
  await db.runAsync('UPDATE fasts SET end_time = ? WHERE end_time IS NULL', [new Date().toISOString()]);
  const r = await db.runAsync('INSERT INTO fasts (start_time, target_h) VALUES (?, ?)', [start.toISOString(), targetH]);
  const f = { id: r.lastInsertRowId, start_time: start.toISOString(), end_time: null, target_h: targetH };
  await scheduleFastEnd(f);
  return f;
}

export async function endFast(id: number) {
  const db = await getDb();
  await db.runAsync('UPDATE fasts SET end_time = ? WHERE id = ?', [new Date().toISOString(), id]);
  await cancelTag(TAG).catch(() => undefined);
}

export async function deleteFast(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM fasts WHERE id = ?', [id]);
}

async function scheduleFastEnd(f: Fast) {
  try {
    await cancelTag(TAG);
    if (!(await ensureNotifyPermission())) return;
    await ensureChannel('jeune', 'Jeûne intermittent');
    const end = new Date(new Date(f.start_time).getTime() + f.target_h * 3600000);
    await scheduleAt(TAG, 'jeune', end, `🎉 Jeûne de ${f.target_h} h terminé`, 'Bravo ! Tu peux rompre le jeûne : commence par un repas équilibré et de l’eau.');
  } catch {
    /* notification facultative */
  }
}

export const fastHours = (f: Fast, now = Date.now()) =>
  ((f.end_time ? new Date(f.end_time).getTime() : now) - new Date(f.start_time).getTime()) / 3600000;
