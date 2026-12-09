import * as SQLite from 'expo-sqlite';
import { getDb } from '../db/database';
import { activeProfileId, dbNameFor } from './active';
import { getProfiles } from './profiles';
import { ProfileScore } from './challengeMath';
import { mondayOf } from '../recap/recap';
import { shiftDay } from '../sleep/sleep';
import { todayISO } from '../utils/format';

/** Lit les chiffres de la semaine dans la base de chaque profil (lecture seule). */

async function scoreFrom(db: SQLite.SQLiteDatabase, from: string, to: string): Promise<ProfileScore['values']> {
  const safe = async <T,>(q: () => Promise<T>, d: T) => {
    try {
      return await q();
    } catch {
      return d;
    }
  };
  const w = await safe(
    () =>
      db.getFirstAsync<{ n: number; sets: number; dur: number }>(
        `SELECT COUNT(DISTINCT w.id) AS n, COUNT(s.id) AS sets, COALESCE(SUM(s.duration_minutes), 0) AS dur
         FROM workouts w LEFT JOIN workout_sets s ON s.workout_id = w.id
         WHERE substr(w.date, 1, 10) >= ? AND substr(w.date, 1, 10) <= ?`,
        [from, to]
      ),
    null
  );
  const acts = await safe(
    () => db.getFirstAsync<{ n: number; m: number }>('SELECT COUNT(*) AS n, COALESCE(SUM(duration_min), 0) AS m FROM health_activities WHERE date >= ? AND date <= ?', [from, to]),
    null
  );
  const steps = await safe(() => db.getFirstAsync<{ s: number }>('SELECT COALESCE(SUM(steps), 0) AS s FROM daily_steps WHERE date >= ? AND date <= ?', [from, to]), null);
  const water = await safe(
    () =>
      db.getFirstAsync<{ n: number }>(
        `SELECT COUNT(*) AS n FROM (SELECT date, SUM(ml) AS ml FROM water_logs WHERE date >= ? AND date <= ? GROUP BY date) WHERE ml >= 1500`,
        [from, to]
      ),
    null
  );
  const logged = await safe(
    () =>
      db.getFirstAsync<{ n: number }>(
        `SELECT COUNT(*) AS n FROM (SELECT date, SUM(calories) AS k FROM nutrition_logs WHERE date >= ? AND date <= ? GROUP BY date) WHERE k >= 800`,
        [from, to]
      ),
    null
  );
  // Musculation : une série ≈ 2,5 min (comme le reste de l'appli) ; cardio : durée saisie.
  const strengthMin = Math.max(0, (w?.sets ?? 0) * 2.5);
  return {
    workouts: (w?.n ?? 0) + (acts?.n ?? 0),
    minutes: Math.round(Math.max(strengthMin, w?.dur ?? 0) + (acts?.m ?? 0)),
    steps: steps?.s ?? 0,
    water: water?.n ?? 0,
    logged: logged?.n ?? 0,
  };
}

/** Semaine `offset` (0 = en cours) pour tous les profils. */
export async function loadChallenge(offset = 0): Promise<{ from: string; to: string; scores: ProfileScore[] }> {
  const from = shiftDay(mondayOf(todayISO()), offset * 7);
  const sunday = shiftDay(from, 6);
  const to = sunday > todayISO() ? todayISO() : sunday;
  const active = activeProfileId();
  const scores: ProfileScore[] = [];
  for (const p of await getProfiles()) {
    let values: ProfileScore['values'];
    if (p.id === active) values = await scoreFrom(await getDb(), from, to);
    else {
      let db: SQLite.SQLiteDatabase | null = null;
      try {
        db = await SQLite.openDatabaseAsync(dbNameFor(p.id));
        values = await scoreFrom(db, from, to);
      } catch {
        values = { workouts: 0, minutes: 0, steps: 0, water: 0, logged: 0 };
      } finally {
        await db?.closeAsync().catch(() => undefined);
      }
    }
    scores.push({ id: p.id, name: p.name, emoji: p.emoji, values });
  }
  return { from, to, scores };
}
