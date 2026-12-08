import { Storage } from 'expo-sqlite/kv-store';
import { getDb, getSettings } from '../db/database';
import { readSleepPrefs } from '../sleep/sleep';
import { todayISO } from '../utils/format';

/** Série de jours actifs, badges, défis de la semaine et mascottes à débloquer. */

const p2 = (x: number) => (x < 10 ? `0${x}` : String(x));
export const isoDay = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDay(new Date(y, m - 1, d + n));
}
export function mondayOf(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return addDays(iso, -((dt.getDay() + 6) % 7));
}

// ----- Statistiques -------------------------------------------------------------------------

export interface MotivationStats {
  activeDays: Set<string>;
  currentStreak: number;
  bestStreak: number;
  activeToday: boolean;
  workouts: number;
  totalKm: number;
  longestKm: number;
  maxSteps: number;
  sleepGoalNights: number;
  waterGoalDays: number;
  weighIns: number;
  photos: number;
  scans: number;
  mealDays: number;
  routesDone: number;
  gpsRuns: number;
  challengesDone: number;
}

const one = async (sql: string, args: any[] = []) => {
  const db = await getDb();
  const r = await db.getFirstAsync<{ v: number | null }>(sql, args);
  return r?.v ?? 0;
};

export async function loadMotivationStats(): Promise<MotivationStats> {
  const db = await getDb();
  const s = await getSettings();
  const sleepPrefs = await readSleepPrefs();
  const workoutDays = await db.getAllAsync<{ d: string }>('SELECT DISTINCT substr(date, 1, 10) AS d FROM workouts');
  const actDays = await db.getAllAsync<{ d: string }>(
    'SELECT date AS d FROM health_activities GROUP BY date HAVING SUM(duration_min) >= 15'
  );
  const stepDays = await db.getAllAsync<{ d: string }>('SELECT date AS d FROM daily_steps WHERE steps >= ?', [s.target_steps]);
  const activeDays = new Set<string>([...workoutDays, ...actDays, ...stepDays].map((r) => r.d));

  // Série : jours consécutifs jusqu'à aujourd'hui (ou hier si aujourd'hui n'est pas encore actif).
  const today = todayISO();
  const activeToday = activeDays.has(today);
  let cur = 0;
  for (let d = activeToday ? today : addDays(today, -1); activeDays.has(d); d = addDays(d, -1)) cur++;
  let best = 0;
  for (const d of activeDays) {
    if (activeDays.has(addDays(d, -1))) continue; // pas un début de série
    let n = 0;
    for (let x = d; activeDays.has(x); x = addDays(x, 1)) n++;
    best = Math.max(best, n);
  }

  const kmSets = await one('SELECT SUM(distance_km) AS v FROM workout_sets');
  const kmActs = await one('SELECT SUM(distance_km) AS v FROM health_activities');
  const longest = Math.max(
    await one('SELECT MAX(distance_km) AS v FROM workout_sets'),
    await one('SELECT MAX(distance_km) AS v FROM health_activities')
  );
  const waterGoal = Math.max(1500, s.body_weight_kg * 35);
  let challengesDone = 0;
  try {
    challengesDone = JSON.parse((await Storage.getItem(CHALLENGES_DONE_KEY)) ?? '[]').length;
  } catch {
    challengesDone = 0;
  }

  return {
    activeDays,
    currentStreak: cur,
    bestStreak: Math.max(best, cur),
    activeToday,
    workouts: await one('SELECT COUNT(*) AS v FROM workouts'),
    totalKm: Math.round((kmSets + kmActs) * 10) / 10,
    longestKm: longest,
    maxSteps: await one('SELECT MAX(steps) AS v FROM daily_steps'),
    sleepGoalNights: await one('SELECT COUNT(DISTINCT date) AS v FROM sleep_nights WHERE nap = 0 AND duration_min >= ?', [sleepPrefs.goalMin - 10]),
    waterGoalDays: await one('SELECT COUNT(*) AS v FROM (SELECT date FROM water_logs GROUP BY date HAVING SUM(ml) >= ?)', [waterGoal]),
    weighIns: await one('SELECT COUNT(*) AS v FROM body_measures WHERE weight_kg IS NOT NULL'),
    photos: await one('SELECT COUNT(*) AS v FROM progress_photos'),
    scans: await one('SELECT COUNT(*) AS v FROM scanned_products'),
    mealDays: await one('SELECT COUNT(DISTINCT date) AS v FROM nutrition_logs'),
    routesDone: await one('SELECT COUNT(*) AS v FROM planned_routes WHERE done = 1'),
    gpsRuns: await one('SELECT COUNT(*) AS v FROM recorded_runs'),
    challengesDone,
  };
}

// ----- Badges --------------------------------------------------------------------------------

export interface BadgeDef {
  id: string;
  emoji: string;
  name: string;
  desc: string;
  test: (s: MotivationStats) => boolean;
  /** Progression 0..1 pour l'affichage des badges verrouillés. */
  progress: (s: MotivationStats) => number;
}

const b = (id: string, emoji: string, name: string, desc: string, value: (s: MotivationStats) => number, target: number): BadgeDef => ({
  id,
  emoji,
  name,
  desc,
  test: (s) => value(s) >= target,
  progress: (s) => Math.min(1, value(s) / target),
});

export const BADGES: BadgeDef[] = [
  b('seance_1', '🎬', 'Premier pas', 'Enregistrer une première séance', (s) => s.workouts, 1),
  b('seance_10', '💪', 'Habitué', '10 séances', (s) => s.workouts, 10),
  b('seance_50', '🏋️', 'Acharné', '50 séances', (s) => s.workouts, 50),
  b('seance_100', '🦾', 'Centurion', '100 séances', (s) => s.workouts, 100),
  b('serie_3', '🔥', 'Lancé', '3 jours actifs d’affilée', (s) => s.bestStreak, 3),
  b('serie_7', '🔥', 'Semaine parfaite', '7 jours actifs d’affilée', (s) => s.bestStreak, 7),
  b('serie_30', '☄️', 'Inarrêtable', '30 jours actifs d’affilée', (s) => s.bestStreak, 30),
  b('km_10', '👟', 'Premiers kilomètres', '10 km cumulés', (s) => s.totalKm, 10),
  b('km_100', '🛣️', 'Grand voyageur', '100 km cumulés', (s) => s.totalKm, 100),
  b('sortie_5', '🏃', '5 km', 'Une sortie de 5 km', (s) => s.longestKm, 5),
  b('sortie_10', '🏅', '10 km', 'Une sortie de 10 km', (s) => s.longestKm, 10),
  b('semi', '🥇', 'Semi', 'Une sortie de 21,1 km', (s) => s.longestKm, 21.1),
  b('pas_10k', '🚶', '10 000 pas', 'Une journée à 10 000 pas', (s) => s.maxSteps, 10000),
  b('pas_20k', '🗺️', 'Explorateur', 'Une journée à 20 000 pas', (s) => s.maxSteps, 20000),
  b('sommeil_7', '😴', 'Bien reposé', '7 nuits à l’objectif', (s) => s.sleepGoalNights, 7),
  b('sommeil_30', '🌙', 'Marchand de sable', '30 nuits à l’objectif', (s) => s.sleepGoalNights, 30),
  b('eau_7', '💧', 'Hydraté', '7 jours à l’objectif d’eau', (s) => s.waterGoalDays, 7),
  b('eau_30', '🌊', 'Poisson', '30 jours à l’objectif d’eau', (s) => s.waterGoalDays, 30),
  b('pesee_10', '⚖️', 'Régulier', '10 pesées', (s) => s.weighIns, 10),
  b('photo_1', '📸', 'Avant / après', 'Une photo de progression', (s) => s.photos, 1),
  b('scan_10', '🔎', 'Détective', '10 produits scannés', (s) => s.scans, 10),
  b('repas_30', '🥗', 'Gourmet organisé', '30 jours de repas notés', (s) => s.mealDays, 30),
  b('parcours_1', '🗺️', 'Aventurier', 'Une sortie planifiée faite', (s) => s.routesDone, 1),
  b('gps_1', '📡', 'En direct', 'Une sortie enregistrée au GPS', (s) => s.gpsRuns, 1),
  b('defi_1', '🎯', 'Relevé', 'Un défi de la semaine réussi', (s) => s.challengesDone, 1),
  b('defi_10', '🏆', 'Champion', '10 défis réussis', (s) => s.challengesDone, 10),
];

const COUNT_KEY = 'fittracker.badges.count';

export async function getUnlockedBadges(): Promise<Map<string, string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; unlocked_at: string }>('SELECT * FROM badges');
  return new Map(rows.map((r) => [r.id, r.unlocked_at]));
}

/** Vérifie les badges et renvoie ceux qui viennent d'être débloqués. */
export async function checkBadges(stats?: MotivationStats): Promise<BadgeDef[]> {
  const s = stats ?? (await loadMotivationStats());
  const have = await getUnlockedBadges();
  const db = await getDb();
  const fresh: BadgeDef[] = [];
  for (const badge of BADGES) {
    if (have.has(badge.id) || !badge.test(s)) continue;
    await db.runAsync('INSERT OR IGNORE INTO badges (id, unlocked_at) VALUES (?, ?)', [badge.id, new Date().toISOString()]);
    fresh.push(badge);
  }
  try {
    Storage.setItemSync(COUNT_KEY, String(have.size + fresh.length));
  } catch {
    /* non critique */
  }
  return fresh;
}

/** Nombre de badges (lecture synchrone, pour les mascottes). */
export function badgeCountSync(): number {
  try {
    return Number(Storage.getItemSync(COUNT_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

// ----- Défis de la semaine ----------------------------------------------------------------------

export interface Challenge {
  id: string;
  emoji: string;
  title: string;
  target: number;
  value: number;
  unit: string;
  done: boolean;
}

const CHALLENGES_DONE_KEY = 'fittracker.challenges.done';

function weekNumber(monday: string): number {
  const [y, m, d] = monday.split('-').map(Number);
  return Math.floor(new Date(y, m - 1, d).getTime() / (7 * 86400000));
}

/**
 * 3 défis adaptés à ton niveau : nombre de séances (moyenne des 4 dernières semaines + 1),
 * pas sur la semaine (+10 %), et un défi qui tourne (eau, sommeil, kilomètres, repas notés).
 */
export async function weeklyChallenges(today = todayISO()): Promise<{ monday: string; sunday: string; list: Challenge[] }> {
  const monday = mondayOf(today);
  const sunday = addDays(monday, 6);
  const past = addDays(monday, -28);
  const s = await getSettings();
  const countWorkouts = async (from: string, to: string) =>
    one('SELECT COUNT(DISTINCT substr(date, 1, 10)) AS v FROM workouts WHERE substr(date, 1, 10) >= ? AND substr(date, 1, 10) <= ?', [from, to]) as Promise<number>;
  const avgSessions = (await countWorkouts(past, addDays(monday, -1))) / 4;
  const sessionsTarget = Math.max(2, Math.min(5, Math.round(avgSessions) + 1));
  const stepsPast = await one('SELECT SUM(steps) AS v FROM daily_steps WHERE date >= ? AND date < ?', [past, monday]);
  const stepsTarget = Math.max(s.target_steps * 5, Math.round(((stepsPast / 4) * 1.1) / 5000) * 5000);

  const list: Challenge[] = [];
  const sessions = await countWorkouts(monday, sunday);
  list.push({ id: 'seances', emoji: '🏋️', title: `${sessionsTarget} séances cette semaine`, target: sessionsTarget, value: sessions, unit: 'séances', done: sessions >= sessionsTarget });
  const steps = await one('SELECT SUM(steps) AS v FROM daily_steps WHERE date >= ? AND date <= ?', [monday, sunday]);
  list.push({
    id: 'pas',
    emoji: '👟',
    title: `${stepsTarget.toLocaleString('fr-FR')} pas sur la semaine`,
    target: stepsTarget,
    value: steps,
    unit: 'pas',
    done: steps >= stepsTarget,
  });

  const rot = weekNumber(monday) % 4;
  if (rot === 0) {
    const goal = Math.max(1500, s.body_weight_kg * 35);
    const days = await one('SELECT COUNT(*) AS v FROM (SELECT date FROM water_logs WHERE date >= ? AND date <= ? GROUP BY date HAVING SUM(ml) >= ?)', [monday, sunday, goal]);
    list.push({ id: 'eau', emoji: '💧', title: '5 jours à l’objectif d’eau', target: 5, value: days, unit: 'jours', done: days >= 5 });
  } else if (rot === 1) {
    const goal = (await readSleepPrefs()).goalMin;
    const n = await one('SELECT COUNT(DISTINCT date) AS v FROM sleep_nights WHERE nap = 0 AND date >= ? AND date <= ? AND duration_min >= ?', [monday, sunday, goal - 10]);
    list.push({ id: 'sommeil', emoji: '😴', title: '4 nuits à ton objectif de sommeil', target: 4, value: n, unit: 'nuits', done: n >= 4 });
  } else if (rot === 2) {
    const km =
      (await one('SELECT SUM(s.distance_km) AS v FROM workout_sets s JOIN workouts w ON w.id = s.workout_id WHERE substr(w.date, 1, 10) >= ? AND substr(w.date, 1, 10) <= ?', [monday, sunday])) +
      (await one('SELECT SUM(distance_km) AS v FROM health_activities WHERE date >= ? AND date <= ?', [monday, sunday]));
    list.push({ id: 'km', emoji: '🏃', title: '15 km de cardio (course, vélo, marche sportive)', target: 15, value: Math.round(km * 10) / 10, unit: 'km', done: km >= 15 });
  } else {
    const n = await one('SELECT COUNT(DISTINCT date) AS v FROM nutrition_logs WHERE date >= ? AND date <= ?', [monday, sunday]);
    list.push({ id: 'repas', emoji: '🥗', title: 'Noter tes repas 5 jours', target: 5, value: n, unit: 'jours', done: n >= 5 });
  }

  // Mémorise les défis réussis (pour les badges).
  try {
    const done: string[] = JSON.parse((await Storage.getItem(CHALLENGES_DONE_KEY)) ?? '[]');
    let changed = false;
    for (const c of list) {
      const key = `${monday}:${c.id}`;
      if (c.done && !done.includes(key)) {
        done.push(key);
        changed = true;
      }
    }
    if (changed) await Storage.setItem(CHALLENGES_DONE_KEY, JSON.stringify(done));
  } catch {
    /* non critique */
  }
  return { monday, sunday, list };
}

