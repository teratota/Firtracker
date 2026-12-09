import * as SQLite from 'expo-sqlite';
import { activeProfileId, dbNameFor } from '../profiles/active';
import type {
  AppStats,
  HealthActivity,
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
export const SCHEMA_VERSION = 15;
export const DEFAULT_TARGET_STEPS = 8000;
export const DEFAULT_BODY_WEIGHT = 75;
export const DEFAULT_REST_SECONDS = 90;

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

CREATE TABLE IF NOT EXISTS health_activities (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  exercise_type INTEGER NOT NULL,
  title TEXT,
  duration_min REAL NOT NULL,
  distance_km REAL,
  calories INTEGER,
  avg_hr INTEGER,
  max_hr INTEGER,
  source TEXT,
  last_modified TEXT
);
CREATE INDEX IF NOT EXISTS idx_health_activities_date ON health_activities(date);

CREATE TABLE IF NOT EXISTS saved_dishes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  ingredients_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS custom_foods (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  per100_json TEXT NOT NULL,
  portion_g REAL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shopping_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  quantity TEXT,
  aisle TEXT NOT NULL,
  checked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meal_plan (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  meal_type TEXT NOT NULL,
  dish_id INTEGER,
  food_id INTEGER,
  label TEXT NOT NULL,
  servings REAL NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_meal_plan_date ON meal_plan(date);

CREATE TABLE IF NOT EXISTS planned_routes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  activity TEXT NOT NULL,
  date TEXT NOT NULL,
  distance_km REAL NOT NULL,
  duration_min REAL,
  waypoints_json TEXT NOT NULL,
  geometry_json TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sleep_nights (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  duration_min REAL NOT NULL,
  awake_min REAL NOT NULL DEFAULT 0,
  light_min REAL NOT NULL DEFAULT 0,
  deep_min REAL NOT NULL DEFAULT 0,
  rem_min REAL NOT NULL DEFAULT 0,
  stages_json TEXT,
  nap INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL,
  origin TEXT
);
CREATE INDEX IF NOT EXISTS idx_sleep_date ON sleep_nights(date);

CREATE TABLE IF NOT EXISTS sleep_journal (
  date TEXT PRIMARY KEY,
  caffeine INTEGER NOT NULL DEFAULT 0,
  alcohol INTEGER NOT NULL DEFAULT 0,
  screens INTEGER NOT NULL DEFAULT 0,
  stress INTEGER NOT NULL DEFAULT 0,
  late_dinner INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS body_measures (
  date TEXT PRIMARY KEY,
  weight_kg REAL,
  body_fat REAL,
  waist_cm REAL,
  hips_cm REAL,
  chest_cm REAL,
  arm_cm REAL,
  thigh_cm REAL,
  neck_cm REAL,
  lean_kg REAL,
  water_kg REAL,
  bmr REAL,
  source TEXT NOT NULL DEFAULT 'manuel'
);

CREATE TABLE IF NOT EXISTS progress_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  file TEXT NOT NULL,
  pose TEXT NOT NULL DEFAULT 'face',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS water_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  ml INTEGER NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_water_date ON water_logs(date);

CREATE TABLE IF NOT EXISTS badges (
  id TEXT PRIMARY KEY,
  unlocked_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recorded_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id INTEGER,
  route_id INTEGER,
  activity TEXT NOT NULL,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  duration_s REAL NOT NULL,
  distance_km REAL NOT NULL,
  elevation_m REAL,
  track_json TEXT NOT NULL,
  splits_json TEXT
);

CREATE TABLE IF NOT EXISTS live_points (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  t REAL NOT NULL,
  lat REAL NOT NULL,
  lon REAL NOT NULL,
  alt REAL,
  acc REAL
);

CREATE TABLE IF NOT EXISTS kv_widget (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS fasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  start_time TEXT NOT NULL,
  end_time TEXT,
  target_h REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_reports (
  week TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  content_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scanned_products (
  barcode TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT,
  score INTEGER,
  product_json TEXT NOT NULL,
  scanned_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS heart_daily (
  date TEXT PRIMARY KEY,
  rhr REAL,
  hrv REAL
);

CREATE TABLE IF NOT EXISTS supplements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  dose TEXT,
  kind TEXT NOT NULL DEFAULT 'complément',
  slots_json TEXT NOT NULL,
  reminder INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS supplement_intakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  supplement_id INTEGER NOT NULL REFERENCES supplements(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  slot TEXT NOT NULL,
  at TEXT NOT NULL,
  UNIQUE (supplement_id, date, slot)
);
CREATE INDEX IF NOT EXISTS idx_supplement_intakes_date ON supplement_intakes(date);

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
/** Base du profil actif (une base par profil). */
let activeDbName = dbNameFor(activeProfileId());

export const currentDbName = () => activeDbName;

/** Ferme la base courante et bascule sur celle d'un autre profil (ouverte au prochain getDb). */
export async function switchDatabase(name: string): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      await db.closeAsync();
    } catch {
      // base déjà fermée ou jamais ouverte
    }
  }
  dbPromise = null;
  activeDbName = name;
}

async function openAndInitialize(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(activeDbName);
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
  if (!cols.some((c) => c.name === 'body_weight_kg')) {
    await db.execAsync(
      `ALTER TABLE user_settings ADD COLUMN body_weight_kg REAL NOT NULL DEFAULT ${DEFAULT_BODY_WEIGHT};`
    );
  }
  if (!cols.some((c) => c.name === 'rest_seconds')) {
    await db.execAsync(
      `ALTER TABLE user_settings ADD COLUMN rest_seconds INTEGER NOT NULL DEFAULT ${DEFAULT_REST_SECONDS};`
    );
  }
  // v13 : composition corporelle (cou pour la méthode US Navy, données de la montre).
  const bcols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(body_measures)');
  for (const c of ['neck_cm', 'lean_kg', 'water_kg', 'bmr']) {
    if (!bcols.some((x) => x.name === c)) await db.execAsync(`ALTER TABLE body_measures ADD COLUMN ${c} REAL;`);
  }
  // v15 : micronutriments de chaque aliment du journal.
  const ncols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(nutrition_logs)');
  if (!ncols.some((c) => c.name === 'micros_json')) await db.execAsync('ALTER TABLE nutrition_logs ADD COLUMN micros_json TEXT;');
  const wcols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(workouts)');
  if (!wcols.some((c) => c.name === 'calories')) {
    await db.execAsync('ALTER TABLE workouts ADD COLUMN calories REAL;');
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
    `SELECT target_calories, target_protein, target_carbs, target_fats, target_steps, body_weight_kg, rest_seconds
     FROM user_settings WHERE id = 1`
  );
  return (
    row ?? {
      target_calories: 2500,
      target_protein: 160,
      target_carbs: 270,
      target_fats: 75,
      target_steps: DEFAULT_TARGET_STEPS,
      body_weight_kg: DEFAULT_BODY_WEIGHT,
      rest_seconds: DEFAULT_REST_SECONDS,
    }
  );
}

export async function updateSettings(s: UserSettings): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO user_settings
       (id, target_calories, target_protein, target_carbs, target_fats, target_steps, body_weight_kg, rest_seconds)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       target_calories = excluded.target_calories,
       target_protein = excluded.target_protein,
       target_carbs = excluded.target_carbs,
       target_fats = excluded.target_fats,
       target_steps = excluded.target_steps,
       body_weight_kg = excluded.body_weight_kg,
       rest_seconds = excluded.rest_seconds`,
    [
      Math.round(s.target_calories),
      s.target_protein,
      s.target_carbs,
      s.target_fats,
      Math.round(s.target_steps),
      s.body_weight_kg,
      Math.round(s.rest_seconds),
    ]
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

/** Calories mangées par jour sur une période (jours sans saisie absents). */
export async function getDailyCalories(from: string, to: string): Promise<Record<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ date: string; kcal: number }>(
    'SELECT date, SUM(calories) AS kcal FROM nutrition_logs WHERE date >= ? AND date <= ? GROUP BY date',
    [from, to]
  );
  const out: Record<string, number> = {};
  for (const r of rows) out[r.date] = r.kcal;
  return out;
}

/** Calories et micronutriments par jour (pour l'analyse des micronutriments). */
export async function getMicrosByDay(
  from: string,
  to: string
): Promise<{ date: string; kcal: number; knownKcal: number; micros: Record<string, number> }[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ date: string; calories: number; micros_json: string | null }>(
    'SELECT date, calories, micros_json FROM nutrition_logs WHERE date >= ? AND date <= ?',
    [from, to]
  );
  const days = new Map<string, { date: string; kcal: number; knownKcal: number; micros: Record<string, number> }>();
  for (const r of rows) {
    const d = days.get(r.date) ?? { date: r.date, kcal: 0, knownKcal: 0, micros: {} };
    d.kcal += r.calories;
    if (r.micros_json) {
      try {
        const m = JSON.parse(r.micros_json) as Record<string, number>;
        d.knownKcal += r.calories;
        for (const [k, v] of Object.entries(m)) if (typeof v === 'number') d.micros[k] = (d.micros[k] ?? 0) + v;
      } catch {
        // ligne ignorée
      }
    }
    days.set(r.date, d);
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Écouteurs appelés après chaque ajout au journal (ex. rappels de repas à reprogrammer). */
const nutritionListeners = new Set<(date: string) => void>();
export function onNutritionLogged(fn: (date: string) => void): () => void {
  nutritionListeners.add(fn);
  return () => nutritionListeners.delete(fn);
}

export async function addNutritionLog(log: NewNutritionLog): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync(
    `INSERT INTO nutrition_logs (date, meal_type, food_name, calories, protein_g, carbs_g, fats_g, micros_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      log.date,
      log.meal_type,
      log.food_name,
      Math.round(log.calories),
      log.protein_g,
      log.carbs_g,
      log.fats_g,
      log.micros && Object.keys(log.micros).length ? JSON.stringify(log.micros) : null,
    ]
  );
  for (const fn of nutritionListeners) {
    try {
      fn(log.date);
    } catch {
      // un écouteur en erreur ne bloque pas la saisie
    }
  }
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
/* Activités Health Connect (Samsung Health…)                          */
/* ------------------------------------------------------------------ */

export async function getHealthActivityVersions(): Promise<Map<string, string | null>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; last_modified: string | null }>(
    'SELECT id, last_modified FROM health_activities'
  );
  return new Map(rows.map((r) => [r.id, r.last_modified]));
}

export async function upsertHealthActivities(list: HealthActivity[]): Promise<void> {
  if (list.length === 0) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const a of list) {
      await db.runAsync(
        `INSERT INTO health_activities
           (id, date, start_time, end_time, exercise_type, title, duration_min, distance_km, calories, avg_hr, max_hr, source, last_modified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           date = excluded.date, start_time = excluded.start_time, end_time = excluded.end_time,
           exercise_type = excluded.exercise_type, title = excluded.title, duration_min = excluded.duration_min,
           distance_km = excluded.distance_km, calories = excluded.calories, avg_hr = excluded.avg_hr,
           max_hr = excluded.max_hr, source = excluded.source, last_modified = excluded.last_modified`,
        [
          a.id,
          a.date,
          a.start_time,
          a.end_time,
          a.exercise_type,
          a.title,
          a.duration_min,
          a.distance_km,
          a.calories,
          a.avg_hr,
          a.max_hr,
          a.source,
          a.last_modified,
        ]
      );
    }
  });
}

/** Supprime les activités d'une période qui n'existent plus dans Health Connect. */
export async function pruneHealthActivities(fromDate: string, keepIds: string[]): Promise<void> {
  const db = await getDb();
  if (keepIds.length === 0) {
    await db.runAsync('DELETE FROM health_activities WHERE date >= ?', [fromDate]);
    return;
  }
  const placeholders = keepIds.map(() => '?').join(', ');
  await db.runAsync(`DELETE FROM health_activities WHERE date >= ? AND id NOT IN (${placeholders})`, [
    fromDate,
    ...keepIds,
  ]);
}

export async function getHealthActivitiesByDate(date: string): Promise<HealthActivity[]> {
  const db = await getDb();
  return db.getAllAsync<HealthActivity>('SELECT * FROM health_activities WHERE date = ? ORDER BY start_time DESC', [
    date,
  ]);
}

export async function getRecentHealthActivities(limit = 15): Promise<HealthActivity[]> {
  const db = await getDb();
  return db.getAllAsync<HealthActivity>('SELECT * FROM health_activities ORDER BY start_time DESC LIMIT ?', [limit]);
}

/* ------------------------------------------------------------------ */
/* Plats composés                                                       */
/* ------------------------------------------------------------------ */

export interface SavedDish {
  id: number;
  name: string;
  ingredients: { code: number; grams: number }[];
}

export async function getSavedDishes(): Promise<SavedDish[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; name: string; ingredients_json: string }>(
    'SELECT id, name, ingredients_json FROM saved_dishes ORDER BY id DESC'
  );
  return rows.map((r) => {
    let ingredients: SavedDish['ingredients'] = [];
    try {
      const raw: unknown = JSON.parse(r.ingredients_json);
      if (Array.isArray(raw)) {
        ingredients = raw
          .map((x) => x as { code?: unknown; grams?: unknown })
          .filter((x) => typeof x.code === 'number' && typeof x.grams === 'number')
          .map((x) => ({ code: x.code as number, grams: x.grams as number }));
      }
    } catch {
      ingredients = [];
    }
    return { id: r.id, name: r.name, ingredients };
  });
}

export async function saveDish(name: string, ingredients: { code: number; grams: number }[]): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync('INSERT INTO saved_dishes (name, ingredients_json, created_at) VALUES (?, ?, ?)', [
    name,
    JSON.stringify(ingredients),
    new Date().toISOString(),
  ]);
  return res.lastInsertRowId;
}

export async function deleteSavedDish(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM saved_dishes WHERE id = ?', [id]);
}

/* ------------------------------------------------------------------ */
/* Aliments ajoutés (étiquettes scannées)                              */
/* ------------------------------------------------------------------ */

export interface CustomFood {
  id: number;
  name: string;
  /** Valeurs pour 100 g : kcal, prot, gluc, sucres, lip, ags, fibres, sel, calcium… */
  per100: Record<string, number>;
  portion_g: number | null;
}

export async function getCustomFoods(): Promise<CustomFood[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; name: string; per100_json: string; portion_g: number | null }>(
    'SELECT id, name, per100_json, portion_g FROM custom_foods ORDER BY id DESC'
  );
  return rows.map((r) => {
    let per100: Record<string, number> = {};
    try {
      const raw: unknown = JSON.parse(r.per100_json);
      if (raw && typeof raw === 'object') {
        for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
          if (typeof v === 'number' && Number.isFinite(v)) per100[k] = v;
        }
      }
    } catch {
      per100 = {};
    }
    return { id: r.id, name: r.name, per100, portion_g: r.portion_g };
  });
}

export async function saveCustomFood(
  name: string,
  per100: Record<string, number>,
  portionG: number | null,
  id?: number
): Promise<number> {
  const db = await getDb();
  if (id) {
    await db.runAsync('UPDATE custom_foods SET name = ?, per100_json = ?, portion_g = ? WHERE id = ?', [
      name,
      JSON.stringify(per100),
      portionG,
      id,
    ]);
    return id;
  }
  const res = await db.runAsync(
    'INSERT INTO custom_foods (name, per100_json, portion_g, created_at) VALUES (?, ?, ?, ?)',
    [name, JSON.stringify(per100), portionG, new Date().toISOString()]
  );
  return res.lastInsertRowId;
}

export async function deleteCustomFood(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM custom_foods WHERE id = ?', [id]);
}

/* ------------------------------------------------------------------ */
/* Planning des repas                                                   */
/* ------------------------------------------------------------------ */

export interface PlannedMeal {
  id: number;
  date: string;
  meal_type: string;
  /** Plat enregistré (Mes plats), aliment scanné (Mes aliments) ou texte libre (les deux à null). */
  dish_id: number | null;
  food_id: number | null;
  label: string;
  /** Plat : nombre de portions (1 = la recette telle qu'enregistrée) ; aliment : grammes / 100. */
  servings: number;
}

export async function getMealPlan(fromDate: string, toDate: string): Promise<PlannedMeal[]> {
  const db = await getDb();
  return db.getAllAsync<PlannedMeal>('SELECT * FROM meal_plan WHERE date >= ? AND date <= ? ORDER BY date ASC, id ASC', [
    fromDate,
    toDate,
  ]);
}

export async function addPlannedMeal(m: Omit<PlannedMeal, 'id'>): Promise<number> {
  const db = await getDb();
  const res = await db.runAsync(
    'INSERT INTO meal_plan (date, meal_type, dish_id, food_id, label, servings) VALUES (?, ?, ?, ?, ?, ?)',
    [m.date, m.meal_type, m.dish_id, m.food_id, m.label, m.servings]
  );
  return res.lastInsertRowId;
}

export async function updatePlannedServings(id: number, servings: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE meal_plan SET servings = ? WHERE id = ?', [servings, id]);
}

export async function deletePlannedMeal(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM meal_plan WHERE id = ?', [id]);
}

/** Copie les repas d'une semaine vers une autre (décalage en jours). */
export async function copyMealPlan(fromDate: string, toDate: string, shiftDays: number): Promise<number> {
  const db = await getDb();
  const rows = await getMealPlan(fromDate, toDate);
  await db.withTransactionAsync(async () => {
    for (const r of rows) {
      const [y, mo, d] = r.date.split('-').map((v) => parseInt(v, 10));
      const nd = new Date(y, mo - 1, d + shiftDays);
      const pad = (v: number) => (v < 10 ? `0${v}` : String(v));
      const date = `${nd.getFullYear()}-${pad(nd.getMonth() + 1)}-${pad(nd.getDate())}`;
      await db.runAsync(
        'INSERT INTO meal_plan (date, meal_type, dish_id, food_id, label, servings) VALUES (?, ?, ?, ?, ?, ?)',
        [date, r.meal_type, r.dish_id, r.food_id, r.label, r.servings]
      );
    }
  });
  return rows.length;
}

/* ------------------------------------------------------------------ */
/* Liste de courses                                                     */
/* ------------------------------------------------------------------ */

export interface ShoppingItem {
  id: number;
  name: string;
  quantity: string | null;
  aisle: string;
  checked: boolean;
}

export async function getShoppingItems(): Promise<ShoppingItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: number; name: string; quantity: string | null; aisle: string; checked: number }>(
    'SELECT id, name, quantity, aisle, checked FROM shopping_items ORDER BY checked ASC, id ASC'
  );
  return rows.map((r) => ({ ...r, checked: r.checked === 1 }));
}

/** Ajoute un article ; si le même nom existe déjà (non coché), la quantité est complétée. */
export async function addShoppingItem(name: string, quantity: string | null, aisle: string): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ id: number; quantity: string | null }>(
    'SELECT id, quantity FROM shopping_items WHERE lower(name) = lower(?) AND checked = 0',
    [name]
  );
  if (existing) {
    const merged = [existing.quantity, quantity].filter((q) => q && q.trim()).join(' + ') || null;
    await db.runAsync('UPDATE shopping_items SET quantity = ? WHERE id = ?', [merged, existing.id]);
    return;
  }
  await db.runAsync('INSERT INTO shopping_items (name, quantity, aisle, checked, created_at) VALUES (?, ?, ?, 0, ?)', [
    name,
    quantity,
    aisle,
    new Date().toISOString(),
  ]);
}

export async function setShoppingChecked(id: number, checked: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE shopping_items SET checked = ? WHERE id = ?', [checked ? 1 : 0, id]);
}

export async function updateShoppingItem(id: number, name: string, quantity: string | null, aisle: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE shopping_items SET name = ?, quantity = ?, aisle = ? WHERE id = ?', [name, quantity, aisle, id]);
}

export async function deleteShoppingItem(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM shopping_items WHERE id = ?', [id]);
}

export async function clearShopping(onlyChecked: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync(onlyChecked ? 'DELETE FROM shopping_items WHERE checked = 1' : 'DELETE FROM shopping_items');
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
    const res = await db.runAsync(
      'INSERT INTO workouts (title, category, date, notes, calories) VALUES (?, ?, ?, ?, ?)',
      [workout.title, workout.category, workout.date, workout.notes, workout.calories ?? null]
    );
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

/**
 * Dernière séance de chaque exercice (clé = nom en minuscules) : date et séries,
 * pour la suggestion de charge (surcharge progressive).
 */
export async function getLastPerformances(): Promise<
  Map<string, { date: string; sets: { reps: number | null; weight_kg: number | null }[] }>
> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ wid: number; date: string; name: string; reps: number | null; weight_kg: number | null }>(
    `SELECT w.id AS wid, w.date AS date, s.exercise_name AS name, s.reps AS reps, s.weight_kg AS weight_kg
     FROM workout_sets s JOIN workouts w ON w.id = s.workout_id
     WHERE s.reps IS NOT NULL
     ORDER BY w.date DESC, w.id DESC, s.set_number ASC
     LIMIT 4000`
  );
  const out = new Map<string, { date: string; sets: { reps: number | null; weight_kg: number | null }[] }>();
  const owner = new Map<string, number>();
  for (const r of rows) {
    const k = r.name.trim().toLowerCase();
    const wid = owner.get(k);
    if (wid === undefined) {
      owner.set(k, r.wid);
      out.set(k, { date: r.date, sets: [{ reps: r.reps, weight_kg: r.weight_kg }] });
    } else if (wid === r.wid) {
      out.get(k)!.sets.push({ reps: r.reps, weight_kg: r.weight_kg });
    }
  }
  return out;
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
       (SELECT COUNT(*) FROM daily_steps) AS step_days,
       (SELECT COUNT(*) FROM health_activities) AS health_activities`
  );
  return row ?? { workouts: 0, sets: 0, nutrition_logs: 0, routines: 0, step_days: 0, health_activities: 0 };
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
  const [settings, workouts, workout_sets, nutrition_logs, routine_templates, daily_steps, health_activities, saved_dishes, custom_foods, shopping_items, meal_plan, scanned_products] =
    await Promise.all([
    db.getAllAsync('SELECT * FROM user_settings'),
    db.getAllAsync('SELECT * FROM workouts ORDER BY date ASC, id ASC'),
    db.getAllAsync('SELECT * FROM workout_sets ORDER BY workout_id ASC, id ASC'),
    db.getAllAsync('SELECT * FROM nutrition_logs ORDER BY date ASC, id ASC'),
    db.getAllAsync('SELECT * FROM routine_templates ORDER BY id ASC'),
    db.getAllAsync('SELECT * FROM daily_steps ORDER BY date ASC'),
    db.getAllAsync('SELECT * FROM health_activities ORDER BY start_time ASC'),
    db.getAllAsync('SELECT * FROM saved_dishes ORDER BY id ASC'),
    db.getAllAsync('SELECT * FROM custom_foods ORDER BY id ASC'),
    db.getAllAsync('SELECT * FROM shopping_items ORDER BY id ASC'),
    db.getAllAsync('SELECT * FROM meal_plan ORDER BY date ASC, id ASC'),
    db.getAllAsync('SELECT barcode, name, brand, score, scanned_at FROM scanned_products ORDER BY scanned_at ASC'),
  ]);
  return {
    app: 'FitTracker',
    schema_version: SCHEMA_VERSION,
    exported_at: new Date().toISOString(),
    tables: { user_settings: settings, workouts, workout_sets, nutrition_logs, routine_templates, daily_steps, health_activities, saved_dishes, custom_foods, shopping_items, meal_plan, scanned_products },
  };
}

// --- Produits scannés (code-barres, Open Food Facts) -------------------------

export interface ScannedRow {
  barcode: string;
  name: string;
  brand: string | null;
  score: number | null;
  product_json: string;
  scanned_at: string;
}

export async function saveScannedProduct(barcode: string, name: string, brand: string | null, score: number | null, productJson: string) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO scanned_products (barcode, name, brand, score, product_json, scanned_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(barcode) DO UPDATE SET name = excluded.name, brand = excluded.brand, score = excluded.score,
       product_json = excluded.product_json, scanned_at = excluded.scanned_at`,
    [barcode, name, brand, score, productJson, new Date().toISOString()]
  );
}

export async function getScannedProduct(barcode: string): Promise<ScannedRow | null> {
  const db = await getDb();
  return (await db.getFirstAsync<ScannedRow>('SELECT * FROM scanned_products WHERE barcode = ?', [barcode])) ?? null;
}

export async function getScannedProducts(limit = 30): Promise<ScannedRow[]> {
  const db = await getDb();
  return db.getAllAsync<ScannedRow>('SELECT * FROM scanned_products ORDER BY scanned_at DESC LIMIT ?', [limit]);
}

export async function deleteScannedProduct(barcode: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM scanned_products WHERE barcode = ?', [barcode]);
}

// --- Sorties planifiées (course / vélo, tracé sur carte) ---------------------

export interface PlannedRoute {
  id: number;
  name: string;
  activity: 'course' | 'velo';
  date: string;
  distance_km: number;
  duration_min: number | null;
  waypoints_json: string;
  geometry_json: string;
  done: number;
  created_at: string;
}

export async function savePlannedRoute(r: Omit<PlannedRoute, 'id' | 'created_at' | 'done'> & { id?: number }) {
  const db = await getDb();
  if (r.id) {
    await db.runAsync(
      'UPDATE planned_routes SET name = ?, activity = ?, date = ?, distance_km = ?, duration_min = ?, waypoints_json = ?, geometry_json = ? WHERE id = ?',
      [r.name, r.activity, r.date, r.distance_km, r.duration_min, r.waypoints_json, r.geometry_json, r.id]
    );
    return r.id;
  }
  const res = await db.runAsync(
    'INSERT INTO planned_routes (name, activity, date, distance_km, duration_min, waypoints_json, geometry_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [r.name, r.activity, r.date, r.distance_km, r.duration_min, r.waypoints_json, r.geometry_json, new Date().toISOString()]
  );
  return res.lastInsertRowId;
}

export async function getPlannedRoutes(): Promise<PlannedRoute[]> {
  const db = await getDb();
  return db.getAllAsync<PlannedRoute>('SELECT * FROM planned_routes ORDER BY done ASC, date ASC, id DESC LIMIT 50');
}

export async function setPlannedRouteDone(id: number, done: boolean) {
  const db = await getDb();
  await db.runAsync('UPDATE planned_routes SET done = ? WHERE id = ?', [done ? 1 : 0, id]);
}

export async function deletePlannedRoute(id: number) {
  const db = await getDb();
  await db.runAsync('DELETE FROM planned_routes WHERE id = ?', [id]);
}

// --- Sommeil (Health Connect + saisie manuelle) -------------------------------

export interface SleepNightRow {
  id: string;
  /** Jour du réveil (YYYY-MM-DD) : la nuit du 6 au 7 est rangée le 7. */
  date: string;
  start_time: string;
  end_time: string;
  duration_min: number;
  awake_min: number;
  light_min: number;
  deep_min: number;
  rem_min: number;
  stages_json: string | null;
  nap: number;
  source: 'montre' | 'manuel';
  origin: string | null;
}

export async function upsertSleepNights(rows: SleepNightRow[]) {
  if (!rows.length) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const r of rows) {
      await db.runAsync(
        `INSERT OR REPLACE INTO sleep_nights (id, date, start_time, end_time, duration_min, awake_min, light_min, deep_min, rem_min, stages_json, nap, source, origin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [r.id, r.date, r.start_time, r.end_time, r.duration_min, r.awake_min, r.light_min, r.deep_min, r.rem_min, r.stages_json, r.nap, r.source, r.origin]
      );
    }
  });
}

/** Nuits et siestes dont le réveil tombe entre `from` et `to` inclus (dates ISO). */
export async function getSleepNights(from: string, to: string): Promise<SleepNightRow[]> {
  const db = await getDb();
  return db.getAllAsync<SleepNightRow>(
    'SELECT * FROM sleep_nights WHERE date >= ? AND date <= ? ORDER BY start_time ASC',
    [from, to]
  );
}

export async function deleteSleepNight(id: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM sleep_nights WHERE id = ?', [id]);
}

export interface SleepJournalRow {
  date: string;
  caffeine: number;
  alcohol: number;
  screens: number;
  stress: number;
  late_dinner: number;
}

export type SleepFactor = Exclude<keyof SleepJournalRow, 'date'>;

/** Journal du soir : `date` = jour du coucher. */
export async function getSleepJournal(from: string, to: string): Promise<SleepJournalRow[]> {
  const db = await getDb();
  return db.getAllAsync<SleepJournalRow>('SELECT * FROM sleep_journal WHERE date >= ? AND date <= ?', [from, to]);
}

export async function setSleepJournalFactor(date: string, factor: SleepFactor, value: boolean) {
  const db = await getDb();
  await db.runAsync('INSERT OR IGNORE INTO sleep_journal (date) VALUES (?)', [date]);
  await db.runAsync(`UPDATE sleep_journal SET ${factor} = ? WHERE date = ?`, [value ? 1 : 0, date]);
}

/** Calories du dîner par jour, pour repérer les dîners copieux. */
export async function getDinnerCalories(from: string, to: string): Promise<Record<string, number>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ date: string; kcal: number }>(
    "SELECT date, SUM(calories) AS kcal FROM nutrition_logs WHERE date >= ? AND date <= ? AND meal_type = 'Dîner' GROUP BY date",
    [from, to]
  );
  const out: Record<string, number> = {};
  for (const r of rows) out[r.date] = r.kcal ?? 0;
  return out;
}

/** Minutes d'entraînement par jour (séances FitTracker estimées + activités de la montre). */
export async function getTrainingMinutes(from: string, to: string): Promise<Record<string, number>> {
  const db = await getDb();
  const out: Record<string, number> = {};
  const acts = await db.getAllAsync<{ date: string; m: number }>(
    'SELECT date, SUM(duration_min) AS m FROM health_activities WHERE date >= ? AND date <= ? GROUP BY date',
    [from, to]
  );
  for (const a of acts) out[a.date] = (out[a.date] ?? 0) + (a.m ?? 0);
  const ws = await db.getAllAsync<{ date: string; sets: number; dur: number }>(
    `SELECT w.date AS date, COUNT(s.id) AS sets, COALESCE(SUM(s.duration_minutes), 0) AS dur
     FROM workouts w LEFT JOIN workout_sets s ON s.workout_id = w.id
     WHERE substr(w.date, 1, 10) >= ? AND substr(w.date, 1, 10) <= ? GROUP BY w.id`,
    [from, to]
  );
  // Une série de musculation ≈ 2,5 min (effort + repos) ; le cardio a sa propre durée.
  for (const w of ws) {
    const d = w.date.slice(0, 10);
    out[d] = (out[d] ?? 0) + Math.max(w.dur, w.sets * 2.5);
  }
  return out;
}
