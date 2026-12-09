import { getBodyMeasures, weightTrend } from '../body/body';
import { getDb, getSettings, getTrainingMinutes } from '../db/database';
import { getWaterByDate } from '../water/water';
import { loadSleepOverview, shiftDay } from '../sleep/sleep';
import { todayISO } from '../utils/format';

/** Bilan d'une semaine (lundi → dimanche), comparé à la semaine d'avant. */

export interface WeekStats {
  from: string;
  to: string;
  workouts: number;
  trainingMin: number;
  /** Tonnage soulevé (reps × kg). */
  volumeKg: number;
  sets: number;
  avgKcal: number | null;
  avgProtein: number | null;
  loggedDays: number;
  targetKcal: number;
  avgSleepMin: number | null;
  avgSleepScore: number | null;
  avgSteps: number | null;
  avgWaterMl: number | null;
  weightStart: number | null;
  weightEnd: number | null;
}

export interface Recap {
  week: WeekStats;
  prev: WeekStats;
  /** « 1er – 7 déc. » */
  label: string;
}

/** Lundi de la semaine contenant `iso`. */
export function mondayOf(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay() || 7;
  return shiftDay(iso, 1 - day);
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : null);

async function weekStats(from: string, to: string, sleepFrom: string): Promise<WeekStats> {
  const db = await getDb();
  const [settings, training, water, measures, sleep] = await Promise.all([
    getSettings(),
    getTrainingMinutes(from, to),
    getWaterByDate(from, to),
    getBodyMeasures(shiftDay(from, -60)),
    loadSleepOverview(to, Math.max(7, Math.round((Date.parse(to) - Date.parse(sleepFrom)) / 86400000) + 1)),
  ]);
  const w = await db.getFirstAsync<{ n: number; sets: number; vol: number }>(
    `SELECT COUNT(DISTINCT w.id) AS n, COUNT(s.id) AS sets, COALESCE(SUM(COALESCE(s.reps, 0) * COALESCE(s.weight_kg, 0)), 0) AS vol
     FROM workouts w LEFT JOIN workout_sets s ON s.workout_id = w.id
     WHERE substr(w.date, 1, 10) >= ? AND substr(w.date, 1, 10) <= ?`,
    [from, to]
  );
  const acts = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM health_activities WHERE date >= ? AND date <= ?', [from, to]);
  const food = await db.getAllAsync<{ date: string; kcal: number; prot: number }>(
    'SELECT date, SUM(calories) AS kcal, SUM(protein_g) AS prot FROM nutrition_logs WHERE date >= ? AND date <= ? GROUP BY date',
    [from, to]
  );
  const logged = food.filter((f) => f.kcal >= 500);
  const steps = await db.getAllAsync<{ steps: number }>('SELECT steps FROM daily_steps WHERE date >= ? AND date <= ? AND steps > 0', [from, to]);
  const nights = sleep.days.filter((d) => d.date >= from && d.date <= to && d.night);
  const trend = weightTrend(measures);
  const at = (iso: string) => {
    const p = [...trend].reverse().find((x) => x.date <= iso);
    return p ? p.trend : null;
  };
  const waterDays = Object.values(water).filter((x) => x > 0);
  return {
    from,
    to,
    workouts: (w?.n ?? 0) + (acts?.n ?? 0),
    trainingMin: Math.round(Object.values(training).reduce((t, x) => t + x, 0)),
    volumeKg: Math.round(w?.vol ?? 0),
    sets: w?.sets ?? 0,
    avgKcal: logged.length ? Math.round(avg(logged.map((f) => f.kcal))!) : null,
    avgProtein: logged.length ? Math.round(avg(logged.map((f) => f.prot))!) : null,
    loggedDays: logged.length,
    targetKcal: settings.target_calories,
    avgSleepMin: nights.length ? Math.round(avg(nights.map((d) => d.night!.duration_min))!) : null,
    avgSleepScore: nights.length ? Math.round(avg(nights.map((d) => d.score ?? 0))!) : null,
    avgSteps: steps.length ? Math.round(avg(steps.map((s) => s.steps))!) : null,
    avgWaterMl: waterDays.length ? Math.round(avg(waterDays)!) : null,
    weightStart: at(shiftDay(from, -1)),
    weightEnd: at(to),
  };
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dm = (iso: string) => {
  const d = Number(iso.slice(8));
  return `${d === 1 ? '1er' : d} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
};

/** `offset` = 0 pour la semaine en cours, -1 pour la précédente… */
export async function loadRecap(offset = 0): Promise<Recap> {
  const monday = shiftDay(mondayOf(todayISO()), offset * 7);
  const sunday = shiftDay(monday, 6);
  const to = sunday > todayISO() ? todayISO() : sunday;
  const prevMonday = shiftDay(monday, -7);
  const [week, prev] = await Promise.all([
    weekStats(monday, to, monday),
    weekStats(prevMonday, shiftDay(monday, -1), prevMonday),
  ]);
  return { week, prev, label: `${dm(monday)} – ${dm(sunday)}` };
}
