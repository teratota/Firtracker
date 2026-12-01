import * as SQLite from 'expo-sqlite';
import type {
  AppStats,
  NewNutritionLog,
  NewWorkout,
  NewWorkoutSet,
  NutritionLog,
  NutritionTotals,
  RoutineTemplate,
  UserSettings,
  Workout,
  WorkoutCategory,
  WorkoutSet,
  WorkoutWithSets,
} from '../types';

export const DB_NAME = 'fittracker.db';
export const SCHEMA_VERSION = 2;
export const DEFAULT_TARGET_STEPS = 8000;

const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Musculation', 'Cardio', 'Hybride')),
  date TEXT NOT NULL,
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_workouts_date ON workouts(date);

CREATE TABLE IF NOT EXISTS workout_sets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise_name TEXT NOT NULL,
  set_number INTEGER NOT NULL,
  reps INTEGER,
  weight_kg REAL,
  distance_km REAL,
  duration_minutes REAL
);
CREATE INDEX IF NOT EXISTS idx_workout_sets_workout ON workout_sets(workout_id);

CREATE TABLE IF NOT EXISTS nutrition_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  meal_type TEXT NOT NULL,
  food_name TEXT NOT NULL,
  calories INTEGER NOT NULL DEFAULT 0,
  protein_g REAL NOT NULL DEFAULT 0,
  carbs_g REAL NOT NULL DEFAULT 0,
  fats_g REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_nutrition_date ON nutrition_logs(date);

CREATE TABLE IF NOT EXISTS routine_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  structure_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  target_calories INTEGER NOT NULL,
  target_protein REAL NOT NULL,
  target_carbs REAL NOT NULL,
  target_fats REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_steps (
  date TEXT PRIMARY KEY,
  steps INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO user_settings (id, target_calories, target_protein, target_carbs, target_fats)
VALUES (1, 2500, 160, 270, 75);
`;

const set = (
  exercise_name: string,
  set_number: number,
  reps: number | null,
  weight_kg: number | null,
  distance_km: number | null = null,
  duration_minutes: number | null = null
): NewWorkoutSet => ({ exercise_name, set_number, reps, weight_kg, distance_km, duration_minutes });

const SEED_ROUTINES: { name: string; category: WorkoutCategory; sets: NewWorkoutSet[] }[] = [
  {
    name: 'Circuit Full Body',
    category: 'Musculation',
    sets: [
      set('Tractions', 1, 8, null),
      set('Tractions', 2, 8, null),
      set('Tractions', 3, 8, null),
      set('Squats', 1, 10, 60),
      set('Squats', 2, 10, 60),
      set('Squats', 3, 10, 60),
      set('Squats', 4, 10, 60),
      set('Pompes lestées', 1, 12, 10),
      set('Pompes lestées', 2, 12, 10),
      set('Pompes lestées', 3, 12, 10),
      set('Curl haltères', 1, 12, 12),
      set('Curl haltères', 2, 12, 12),
      set('Curl haltères', 3, 12, 12),
    ],
  },
  {
    name: 'Sortie Endurance 10 km',
    category: 'Cardio',
    sets: [set('Course à pied', 1, null, null, 10, 55)],
  },
];

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function openAndInitialize(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync(SCHEMA_SQL);
  await migrate(db);
  await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  await seedRoutines(db);
  return db;
}

/** Migrations incrémentales (les tables nouvelles sont créées par SCHEMA_SQL). */
async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(user_settings)');
  if (!cols.some((c) => c.name === 'target_steps')) {
    await db.execAsync(
      `ALTER TABLE user_settings ADD COLUMN target_steps INTEGER NOT NULL DEFAULT ${DEFAULT_TARGET_STEPS};`
    );
  }
}

async function seedRoutines(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM routine_templates');
  if ((row?.count ?? 0) > 0) return;
  await db.withTransactionAsync(async () => {
    for (const r of SEED_ROUTINES) {
      await db.runAsync(
        'INSERT INTO routine_templates (name, category, structure_json) VALUES (?, ?, ?)',
        [r.name, r.category, JSON.stringify(r.sets)]
      );
    }
  });
}

/** Retourne la connexion unique, en initialisant la base au premier appel. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = openAndInitialize().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export const initDatabase = getDb;

/* ------------------------------------------------------------------ */
/* Réglages                                                            */
/* ------------------------------------------------------------------ */

export async function getSettings(): Promise<UserSettings> {
  const db = await getDb();
  const row = await db.getFirstAsync<UserSettings>(
    'SELECT target_calories, target_protein, target_carbs, target_fats, target_steps FROM user_settings WHERE id = 1'
  );
  return (
    row ?? {
      target_calories: 2500,
      target_protein: 160,
      target_carbs: 270,
      target_fats: 75,
      target_steps: DEFAULT_TARGET_STEPS,
    }
  );
}

export async function updateSettings(s: UserSettings): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO user_settings (id, target_calories, target_protein, target_carbs, target_fats, target_steps)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       target_calories = excluded.target_calories,
       target_protein = excluded.target_protein,
       target_carbs = excluded.target_carbs,
       target_fats = excluded.target_fats,
       target_steps = excluded.target_steps`,
    [Math.round(s.target_calories), s.target_protein, s.target_carbs, s.target_fats, Math.round(s.target_steps)]
  );
}

/* ------------------------------------------------------------------ */
/* Nutrition                                                           */
/* ------------------------------------------------------------------ */

export async function getNutritionLogs(date: string): Promise<NutritionLog[]> {
  const db = await getDb();
  return db.getAllAsync<NutritionLog>('SELECT * FROM nutrition_logs WHERE date = ? ORDER BY id ASC', [date]);
}

export async function getNutritionTotals(date: string): Promise<NutritionTotals> {
  const db = await getDb();
  const row = await db.getFirstAsync<NutritionTotals>(
    `SELECT
       COALESCE(SUM(calories), 0) AS calories,
       COALESCE(SUM(protein_g), 0) AS protein_g,
       COALESCE(SUM(carbs_g), 0) AS carbs_g,
       COALESCE(SUM(fats_g), 0) AS fats_g
     FROM nutrition_logs WHERE date = ?`,
    [date]
  );
  return row ?? { calories: 0, protein_g: 0, carbs_g: 0, fats_g: 0 };
}

export async function addNutritionLog(log: NewNutritionLog): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync(
    `INSERT INTO nutrition_logs (date, meal_type, food_name, calories, protein_g, carbs_g, fats_g)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [log.date, log.meal_type, log.food_name, Math.round(log.calories), log.protein_g, log.carbs_g, log.fats_g]
  );
  return res.lastInsertRowId;
}

export async function deleteNutritionLog(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM nutrition_logs WHERE id = ?', [id]);
}

/* ------------------------------------------------------------------ */
/* Pas                                                                 */
/* ------------------------------------------------------------------ */

export async function getSteps(date: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ steps: number }>('SELECT steps FROM daily_steps WHERE date = ?', [date]);
  return row?.steps ?? 0;
}

/** Enregistre le total de pas d'un jour (cache local des valeurs lues dans Health Connect). */
export async function saveSteps(date: string, steps: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO daily_steps (date, steps) VALUES (?, ?)
     ON CONFLICT(date) DO UPDATE SET steps = excluded.steps`,
    [date, Math.max(0, Math.round(steps))]
  );
}

export async function getRecentSteps(limit = 7): Promise<{ date: string; steps: number }[]> {
  const db = await getDb();
  return db.getAllAsync<{ date: string; steps: number }>(
    'SELECT date, steps FROM daily_steps ORDER BY date DESC LIMIT ?',
    [limit]
  );
}

/* ------------------------------------------------------------------ */
/* Séances                                                             */
/* ------------------------------------------------------------------ */

async function attachSets(db: SQLite.SQLiteDatabase, workouts: Workout[]): Promise<WorkoutWithSets[]> {
  if (workouts.length === 0) return [];
  const ids = workouts.map((w) => w.id);
  const placeholders = ids.map(() => '?').join(', ');
  const sets = await db.getAllAsync<WorkoutSet>(
    `SELECT * FROM workout_sets WHERE workout_id IN (${placeholders}) ORDER BY workout_id ASC, id ASC`,
    ids
  );
  const byWorkout = new Map<number, WorkoutSet[]>();
  for (const s of sets) {
    const list = byWorkout.get(s.workout_id) ?? [];
    list.push(s);
    byWorkout.set(s.workout_id, list);
  }
  return workouts.map((w) => ({ ...w, sets: byWorkout.get(w.id) ?? [] }));
}

export async function getWorkoutsByDate(date: string): Promise<WorkoutWithSets[]> {
  const db = await getDb();
  const workouts = await db.getAllAsync<Workout>('SELECT * FROM workouts WHERE date = ? ORDER BY id DESC', [date]);
  return attachSets(db, workouts);
}

export async function getRecentWorkouts(limit = 10): Promise<WorkoutWithSets[]> {
  const db = await getDb();
  const workouts = await db.getAllAsync<Workout>('SELECT * FROM workouts ORDER BY date DESC, id DESC LIMIT ?', [
    limit,
  ]);
  return attachSets(db, workouts);
}

export async function saveWorkout(workout: NewWorkout, sets: NewWorkoutSet[]): Promise<number> {
  const db = await getDb();
  let workoutId = 0;
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync('INSERT INTO workouts (title, category, date, notes) VALUES (?, ?, ?, ?)', [
      workout.title,
      workout.category,
      workout.date,
      workout.notes,
    ]);
    workoutId = res.lastInsertRowId;
    for (const s of sets) {
      await db.runAsync(
        `INSERT INTO workout_sets
           (workout_id, exercise_name, set_number, reps, weight_kg, distance_km, duration_minutes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [workoutId, s.exercise_name, s.set_number, s.reps, s.weight_kg, s.distance_km, s.duration_minutes]
      );
    }
  });
  return workoutId;
}

export async function deleteWorkout(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM workouts WHERE id = ?', [id]);
}

/* ------------------------------------------------------------------ */
/* Routines                                                            */
/* ------------------------------------------------------------------ */

export async function getRoutines(): Promise<RoutineTemplate[]> {
  const db = await getDb();
  return db.getAllAsync<RoutineTemplate>('SELECT * FROM routine_templates ORDER BY id ASC');
}

export async function addRoutine(name: string, category: WorkoutCategory, sets: NewWorkoutSet[]): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync('INSERT INTO routine_templates (name, category, structure_json) VALUES (?, ?, ?)', [
    name,
    category,
    JSON.stringify(sets),
  ]);
  return res.lastInsertRowId;
}

export async function deleteRoutine(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM routine_templates WHERE id = ?', [id]);
}

export function parseRoutineSets(routine: RoutineTemplate): NewWorkoutSet[] {
  try {
    const raw: unknown = JSON.parse(routine.structure_json);
    if (!Array.isArray(raw)) return [];
    const toNum = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    return raw
      .filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null)
      .map((r, i) => ({
        exercise_name: typeof r.exercise_name === 'string' ? r.exercise_name : `Exercice ${i + 1}`,
        set_number: toNum(r.set_number) ?? i + 1,
        reps: toNum(r.reps),
        weight_kg: toNum(r.weight_kg),
        distance_km: toNum(r.distance_km),
        duration_minutes: toNum(r.duration_minutes),
      }));
  } catch {
    return [];
  }
}

/* ------------------------------------------------------------------ */
/* Statistiques & export                                               */
/* ------------------------------------------------------------------ */

export async function getStats(): Promise<AppStats> {
  const db = await getDb();
  const row = await db.getFirstAsync<AppStats>(
    `SELECT
       (SELECT COUNT(*) FROM workouts) AS workouts,
       (SELECT COUNT(*) FROM workout_sets) AS sets,
       (SELECT COUNT(*) FROM nutrition_logs) AS nutrition_logs,
       (SELECT COUNT(*) FROM routine_templates) AS routines,
       (SELECT COUNT(*) FROM daily_steps) AS step_days`
  );
  return row ?? { workouts: 0, sets: 0, nutrition_logs: 0, routines: 0, step_days: 0 };
}

/**
 * Force l'écriture du journal WAL dans le fichier principal puis
 * retourne l'URI file:// du fichier fittracker.db.
 */
export async function prepareDatabaseFileForExport(): Promise<string> {
  const db = await getDb();
  await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE);');
  const path = db.databasePath;
  return path.startsWith('file://') ? path : `file://${path}`;
}

export async function exportAllAsJson(): Promise<Record<string, unknown>> {
  const db = await getDb();
  const [settings, workouts, workout_sets, nutrition_logs, routine_templates, daily_steps] = await Promise.all([
    db.getAllAsync('SELECT * FROM user_settings'),
    db.getAllAsync('SELECT * FROM workouts ORDER BY date ASC, id ASC'),
    db.getAllAsync('SELECT * FROM workout_sets ORDER BY workout_id ASC, id ASC'),
    db.getAllAsync('SELECT * FROM nutrition_logs ORDER BY date ASC, id ASC'),
    db.getAllAsync('SELECT * FROM routine_templates ORDER BY id ASC'),
    db.getAllAsync('SELECT * FROM daily_steps ORDER BY date ASC'),
  ]);
  return {
    app: 'FitTracker',
    schema_version: SCHEMA_VERSION,
    exported_at: new Date().toISOString(),
    tables: { user_settings: settings, workouts, workout_sets, nutrition_logs, routine_templates, daily_steps },
  };
}
