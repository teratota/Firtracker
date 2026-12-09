import { AppState, DeviceEventEmitter } from 'react-native';
import { connectedWatches, drainEvents, onWearEvent, putState, wearAvailable } from '../../modules/wear-link';
import { getNutritionTotals, getRoutines, getSettings, getSteps, parseRoutineSets } from '../db/database';
import { isMainProfile } from '../profiles/active';
import { addWater, getWaterByDate, readWaterPrefs, waterGoal } from '../water/water';
import { todayISO } from '../utils/format';
import type { NewWorkoutSet } from '../types';

/**
 * Liaison avec l'appli FitTracker de la Galaxy Watch (Wear OS, Data Layer Bluetooth).
 * Téléphone → montre : un état « /state » (stats du jour, eau, séances prêtes, temps de repos).
 * Montre → téléphone : des événements « /event/… » (verre d'eau…), mis en file même appli fermée.
 */

export const WEAR_CHANGED = 'fittracker-wear-changed';

export interface WatchSession {
  id: string;
  title: string;
  exercises: { name: string; sets: { reps: number | null; kg: number | null; min: number | null }[] }[];
}

let draft: WatchSession | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function toSession(id: string, title: string, sets: NewWorkoutSet[]): WatchSession {
  const ex: WatchSession['exercises'] = [];
  for (const s of sets) {
    let e = ex.find((x) => x.name === s.exercise_name);
    if (!e) {
      e = { name: s.exercise_name, sets: [] };
      ex.push(e);
    }
    e.sets.push({ reps: s.reps, kg: s.weight_kg, min: s.duration_minutes });
  }
  return { id, title, exercises: ex };
}

/** Séance en cours de préparation dans l'onglet Séances (envoyée en premier à la montre). */
export function setWatchDraft(title: string, sets: NewWorkoutSet[]) {
  const valid = sets.filter((s) => s.exercise_name.trim());
  draft = valid.length ? toSession('draft', title.trim() || 'Séance du jour', valid) : null;
  pushWatchState();
}

async function buildState() {
  const today = todayISO();
  const [s, totals, routines, wprefs] = await Promise.all([getSettings(), getNutritionTotals(today), getRoutines(), readWaterPrefs()]);
  const water = (await getWaterByDate(today, today))[today] ?? 0;
  const goal = (await waterGoal(today)).goal;
  const sessions: WatchSession[] = [];
  if (draft) sessions.push(draft);
  for (const r of routines.slice(0, 8)) {
    const sets = parseRoutineSets(r);
    if (sets.length) sessions.push(toSession(`routine-${r.id}`, r.name, sets));
  }
  return {
    v: 1,
    updatedAt: Date.now(),
    date: today,
    steps: await getSteps(today).catch(() => 0),
    stepsGoal: s.target_steps,
    kcalLeft: Math.round(s.target_calories - totals.calories),
    water: { ml: water, goal, glass: wprefs.glassMl },
    restSeconds: s.rest_seconds,
    sessions,
  };
}

/** Envoie l'état à la montre (regroupé sur 1,5 s pour éviter les rafales). */
export function pushWatchState() {
  if (!isMainProfile()) return;
  if (!wearAvailable) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(async () => {
    timer = null;
    try {
      await putState('/state', await buildState());
    } catch (e) {
      console.warn('Wear push error', e);
    }
  }, 1500);
}

/** Applique les actions faites sur la montre pendant que l'appli était fermée ou ouverte. */
export async function processWatchEvents(): Promise<number> {
  // La montre appartient au profil principal : ses verres d'eau attendent qu'il soit actif.
  if (!isMainProfile()) return 0;
  const events = await drainEvents();
  let n = 0;
  for (const e of events) {
    try {
      if (e.type === 'water' && typeof e.ml === 'number' && e.ml > 0 && e.ml <= 2000) {
        await addWater(typeof e.date === 'string' ? e.date : todayISO(), Math.round(e.ml));
        n++;
      }
    } catch (err) {
      console.warn('Wear event error', err);
    }
  }
  if (n) {
    DeviceEventEmitter.emit(WEAR_CHANGED);
    pushWatchState();
  }
  return n;
}

let started = false;

/** À appeler une fois au démarrage de l'appli. */
export function initWearSync() {
  if (started || !wearAvailable) return;
  started = true;
  processWatchEvents().catch(() => undefined);
  pushWatchState();
  onWearEvent(() => {
    processWatchEvents().catch(() => undefined);
  });
  AppState.addEventListener('change', (st) => {
    if (st === 'active') {
      processWatchEvents().catch(() => undefined);
      pushWatchState();
    }
  });
}

export { connectedWatches, wearAvailable };
