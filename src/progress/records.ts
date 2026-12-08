import { getDb } from '../db/database';
import { Muscle, MUSCLE_LABELS, musclesFor } from '../data/muscles';

/** Records personnels et progression, calculés à partir des séries enregistrées. */

export interface SetRow {
  workout_id: number;
  date: string;
  exercise_name: string;
  reps: number | null;
  weight_kg: number | null;
  distance_km: number | null;
  duration_minutes: number | null;
}

/** Charge max estimée sur 1 répétition (formule d'Epley), fiable jusqu'à ~12 reps. */
export function oneRepMax(weight: number, reps: number): number {
  if (reps <= 1) return weight;
  return weight * (1 + Math.min(reps, 12) / 30);
}

export interface ExerciseRecord {
  name: string;
  kind: 'force' | 'poids-du-corps' | 'cardio';
  /** Meilleure charge max estimée (kg). */
  best1rm: number | null;
  heaviest: number | null;
  heaviestReps: number | null;
  mostReps: number | null;
  longestKm: number | null;
  /** Meilleure allure en min/km (course) sur ≥ 1 km. */
  bestPace: number | null;
  sessions: number;
  lastDate: string;
  recordDate: string;
}

async function allSets(): Promise<SetRow[]> {
  const db = await getDb();
  return db.getAllAsync<SetRow>(
    `SELECT s.workout_id, substr(w.date, 1, 10) AS date, s.exercise_name, s.reps, s.weight_kg, s.distance_km, s.duration_minutes
     FROM workout_sets s JOIN workouts w ON w.id = s.workout_id ORDER BY w.date ASC, s.id ASC`
  );
}

const norm = (n: string) => n.trim();

function computeRecords(sets: SetRow[]): Map<string, ExerciseRecord> {
  const out = new Map<string, ExerciseRecord>();
  const sessions = new Map<string, Set<number>>();
  for (const s of sets) {
    const name = norm(s.exercise_name);
    let r = out.get(name);
    if (!r) {
      r = {
        name,
        kind: 'poids-du-corps',
        best1rm: null,
        heaviest: null,
        heaviestReps: null,
        mostReps: null,
        longestKm: null,
        bestPace: null,
        sessions: 0,
        lastDate: s.date,
        recordDate: s.date,
      };
      out.set(name, r);
      sessions.set(name, new Set());
    }
    sessions.get(name)!.add(s.workout_id);
    r.lastDate = s.date;
    if (s.weight_kg && s.weight_kg > 0 && s.reps && s.reps > 0) {
      r.kind = 'force';
      const e = oneRepMax(s.weight_kg, s.reps);
      if (r.best1rm === null || e > r.best1rm + 1e-6) {
        r.best1rm = Math.round(e * 10) / 10;
        r.recordDate = s.date;
      }
      if (r.heaviest === null || s.weight_kg > r.heaviest || (s.weight_kg === r.heaviest && s.reps > (r.heaviestReps ?? 0))) {
        r.heaviest = s.weight_kg;
        r.heaviestReps = s.reps;
      }
    } else if (s.reps && s.reps > 0) {
      if (r.mostReps === null || s.reps > r.mostReps) {
        r.mostReps = s.reps;
        if (r.kind !== 'force') r.recordDate = s.date;
      }
    }
    if (s.distance_km && s.distance_km > 0) {
      r.kind = 'cardio';
      if (r.longestKm === null || s.distance_km > r.longestKm) {
        r.longestKm = s.distance_km;
        r.recordDate = s.date;
      }
      if (s.duration_minutes && s.distance_km >= 1) {
        const pace = s.duration_minutes / s.distance_km;
        if (pace > 2 && (r.bestPace === null || pace < r.bestPace)) r.bestPace = pace;
      }
    }
  }
  for (const [name, r] of out) r.sessions = sessions.get(name)!.size;
  return out;
}

export async function getRecords(): Promise<ExerciseRecord[]> {
  const recs = [...computeRecords(await allSets()).values()];
  return recs.sort((a, b) => b.lastDate.localeCompare(a.lastDate));
}

export interface NewRecord {
  name: string;
  text: string;
}

/**
 * Records battus par une séance : compare ses séries à tout l'historique d'avant.
 * Rien n'est signalé pour un exercice fait pour la première fois.
 */
export async function recordsBrokenBy(workoutId: number): Promise<NewRecord[]> {
  const sets = await allSets();
  const before = computeRecords(sets.filter((s) => s.workout_id !== workoutId));
  const mine = computeRecords(sets.filter((s) => s.workout_id === workoutId));
  const out: NewRecord[] = [];
  for (const [name, m] of mine) {
    const b = before.get(name);
    if (!b) continue;
    if (m.best1rm && b.best1rm && m.best1rm > b.best1rm + 0.4) {
      out.push({ name, text: `${name} : ${m.heaviest} kg × ${m.heaviestReps} (max estimé ${m.best1rm} kg, +${(m.best1rm - b.best1rm).toFixed(1)})` });
    } else if (m.mostReps && b.mostReps && m.mostReps > b.mostReps && m.kind !== 'force') {
      out.push({ name, text: `${name} : ${m.mostReps} répétitions d'affilée (+${m.mostReps - b.mostReps})` });
    } else if (m.longestKm && b.longestKm && m.longestKm > b.longestKm + 0.05) {
      out.push({ name, text: `${name} : ${m.longestKm.toFixed(1)} km, ta plus longue sortie` });
    } else if (m.bestPace && b.bestPace && m.bestPace < b.bestPace - 0.05) {
      out.push({ name, text: `${name} : meilleure allure ${paceLabel(m.bestPace)}` });
    }
  }
  return out;
}

export function paceLabel(minPerKm: number): string {
  const m = Math.floor(minPerKm);
  const s = Math.round((minPerKm - m) * 60);
  return `${m}:${String(s === 60 ? 0 : s).padStart(2, '0')} /km`;
}

/** Historique d'un exercice : meilleure valeur par séance. */
export async function exerciseHistory(name: string): Promise<{ date: string; value: number; detail: string }[]> {
  const sets = (await allSets()).filter((s) => norm(s.exercise_name) === norm(name));
  const by = new Map<number, { date: string; value: number; detail: string }>();
  for (const s of sets) {
    let value = 0;
    let detail = '';
    if (s.weight_kg && s.reps) {
      value = oneRepMax(s.weight_kg, s.reps);
      detail = `${s.weight_kg} kg × ${s.reps}`;
    } else if (s.distance_km) {
      value = s.distance_km;
      detail = `${s.distance_km} km${s.duration_minutes ? ` en ${Math.round(s.duration_minutes)} min` : ''}`;
    } else if (s.reps) {
      value = s.reps;
      detail = `${s.reps} reps`;
    } else continue;
    const cur = by.get(s.workout_id);
    if (!cur || value > cur.value) by.set(s.workout_id, { date: s.date, value: Math.round(value * 10) / 10, detail });
  }
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Séries par muscle (principal = 1, secondaire = 0,5) sur les `weeks` dernières semaines. */
export async function weeklyMuscleSets(weeks = 8): Promise<{ weekStart: string; sets: Partial<Record<Muscle, number>> }[]> {
  const sets = await allSets();
  const monday = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7));
    const p = (x: number) => (x < 10 ? `0${x}` : String(x));
    return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
  };
  const now = new Date();
  const p = (x: number) => (x < 10 ? `0${x}` : String(x));
  const starts: string[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i * 7);
    starts.push(monday(`${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`));
  }
  const res = new Map(starts.map((s) => [s, {} as Partial<Record<Muscle, number>>]));
  const cache = new Map<string, ReturnType<typeof musclesFor>>();
  for (const s of sets) {
    const wk = res.get(monday(s.date));
    if (!wk || s.distance_km) continue;
    const name = norm(s.exercise_name);
    if (!cache.has(name)) cache.set(name, musclesFor(name));
    const mu = cache.get(name)!;
    for (const m of mu.primary) wk[m] = (wk[m] ?? 0) + 1;
    for (const m of mu.secondary) wk[m] = (wk[m] ?? 0) + 0.5;
  }
  return starts.map((w) => ({ weekStart: w, sets: res.get(w)! }));
}

export const muscleLabel = (m: Muscle) => MUSCLE_LABELS[m];
