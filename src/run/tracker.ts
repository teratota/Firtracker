import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Storage } from 'expo-sqlite/kv-store';
import { getDb } from '../db/database';

/**
 * Enregistrement GPS d'une sortie.
 * Les positions arrivent par une tâche d'arrière-plan (service de premier plan Android avec notification),
 * donc l'enregistrement continue écran éteint, téléphone dans la poche. Elles sont écrites dans `live_points`.
 * Si l'accès « toujours » à la position est refusé, on bascule sur un suivi au premier plan (écran allumé).
 */

export const RUN_TASK = 'fittracker-run-gps';
const STATE_KEY = 'fittracker.run.state';

export interface LivePoint {
  id: number;
  t: number;
  lat: number;
  lon: number;
  alt: number | null;
  acc: number | null;
}

export type RunActivity = 'course' | 'velo' | 'marche';

export interface RunState {
  activity: RunActivity;
  routeId: number | null;
  startedAt: number;
  /** Durée cumulée des pauses (ms) et début de la pause en cours. */
  pausedMs: number;
  pausedAt: number | null;
  mode: 'background' | 'foreground';
}

async function savePoints(locs: Location.LocationObject[]) {
  if (!locs.length) return;
  const st = await readRunState();
  if (!st || st.pausedAt) return; // en pause : on ignore les positions
  const db = await getDb();
  for (const l of locs) {
    await db.runAsync('INSERT INTO live_points (t, lat, lon, alt, acc) VALUES (?, ?, ?, ?, ?)', [
      l.timestamp,
      l.coords.latitude,
      l.coords.longitude,
      l.coords.altitude ?? null,
      l.coords.accuracy ?? null,
    ]);
  }
}

// Doit être défini au chargement du module (importé dans App.tsx).
TaskManager.defineTask(RUN_TASK, async ({ data, error }) => {
  if (error) return;
  const locs = (data as any)?.locations as Location.LocationObject[] | undefined;
  if (locs) await savePoints(locs);
});

export async function readRunState(): Promise<RunState | null> {
  try {
    const raw = await Storage.getItem(STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function writeRunState(s: RunState | null) {
  if (s) await Storage.setItem(STATE_KEY, JSON.stringify(s));
  else await Storage.removeItem(STATE_KEY);
}

let fgSub: Location.LocationSubscription | null = null;

const OPTIONS = (activity: RunActivity): Location.LocationTaskOptions => ({
  accuracy: Location.Accuracy.BestForNavigation,
  timeInterval: 2000,
  distanceInterval: activity === 'velo' ? 8 : 4,
  showsBackgroundLocationIndicator: true,
  pausesUpdatesAutomatically: false,
  foregroundService: {
    notificationTitle: activity === 'velo' ? '🚴 Sortie vélo en cours' : activity === 'marche' ? '🚶 Marche en cours' : '🏃 Course en cours',
    notificationBody: 'FitTracker enregistre ton parcours GPS',
    notificationColor: '#19C3F0',
    killServiceOnDestroy: false,
  },
});

/** Demande les autorisations. 'background' = suivi écran éteint possible. */
export async function askGpsPermission(): Promise<'background' | 'foreground' | 'denied'> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) return 'denied';
  try {
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.granted) return 'background';
  } catch {
    /* refusé */
  }
  return 'foreground';
}

export async function startTracking(activity: RunActivity, routeId: number | null, mode: 'background' | 'foreground') {
  const db = await getDb();
  await db.runAsync('DELETE FROM live_points');
  await writeRunState({ activity, routeId, startedAt: Date.now(), pausedMs: 0, pausedAt: null, mode });
  if (mode === 'background') {
    await Location.startLocationUpdatesAsync(RUN_TASK, OPTIONS(activity));
  } else {
    fgSub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2000, distanceInterval: 4 },
      (l) => {
        savePoints([l]).catch(() => undefined);
      }
    );
  }
}

/** Reprend le suivi au premier plan si l'appli a été relancée pendant une sortie. */
export async function resumeForegroundIfNeeded() {
  const st = await readRunState();
  if (!st || st.mode !== 'foreground' || fgSub) return;
  fgSub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2000, distanceInterval: 4 }, (l) => {
    savePoints([l]).catch(() => undefined);
  });
}

export async function setPaused(paused: boolean) {
  const st = await readRunState();
  if (!st) return;
  if (paused && !st.pausedAt) st.pausedAt = Date.now();
  if (!paused && st.pausedAt) {
    st.pausedMs += Date.now() - st.pausedAt;
    st.pausedAt = null;
  }
  await writeRunState(st);
}

export async function stopTracking() {
  try {
    if (await TaskManager.isTaskRegisteredAsync(RUN_TASK)) await Location.stopLocationUpdatesAsync(RUN_TASK);
  } catch {
    /* déjà arrêté */
  }
  fgSub?.remove();
  fgSub = null;
}

export async function clearRun() {
  await stopTracking();
  await writeRunState(null);
  const db = await getDb();
  await db.runAsync('DELETE FROM live_points');
}

export async function livePoints(afterId = 0): Promise<LivePoint[]> {
  const db = await getDb();
  return db.getAllAsync<LivePoint>('SELECT * FROM live_points WHERE id > ? ORDER BY id ASC', [afterId]);
}

// ----- Calculs -------------------------------------------------------------------------------

export function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371000;
  const t = Math.PI / 180;
  const dLa = (b.lat - a.lat) * t;
  const dLo = (b.lon - a.lon) * t;
  const x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export interface TrackStats {
  distanceM: number;
  elevationM: number;
  /** Points retenus (précision correcte, pas de saut aberrant). */
  kept: LivePoint[];
  /** Temps cumulé (ms) au passage de chaque km. */
  splits: { km: number; atMs: number }[];
}

/** Filtre les points imprécis (> 35 m) et les sauts impossibles, puis cumule distance et dénivelé positif. */
export function computeStats(points: LivePoint[], maxSpeed = 15): TrackStats {
  const kept: LivePoint[] = [];
  let d = 0;
  let up = 0;
  let altRef: number | null = null;
  let moving = 0;
  const splits: { km: number; atMs: number }[] = [];
  for (const p of points) {
    if (p.acc !== null && p.acc > 35) continue;
    const prev = kept[kept.length - 1];
    if (prev) {
      const step = haversine(prev, p);
      const dt = Math.max(0.5, (p.t - prev.t) / 1000);
      if (step / dt > maxSpeed) continue;
      if (step < 2) continue; // bruit à l'arrêt
      const before = d;
      d += step;
      if (dt <= 20) moving += dt * 1000; // les longs trous (pause, tunnel) ne comptent pas
      if (Math.floor(d / 1000) > Math.floor(before / 1000)) splits.push({ km: Math.floor(d / 1000), atMs: moving });
    }
    if (p.alt !== null) {
      if (altRef === null) altRef = p.alt;
      else if (p.alt - altRef > 3) {
        up += p.alt - altRef;
        altRef = p.alt;
      } else if (altRef - p.alt > 3) altRef = p.alt;
    }
    kept.push(p);
  }
  return { distanceM: d, elevationM: Math.round(up), kept, splits };
}

export function elapsedMs(st: RunState, now = Date.now()): number {
  return now - st.startedAt - st.pausedMs - (st.pausedAt ? now - st.pausedAt : 0);
}

export function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

export function fmtPace(secPerKm: number | null): string {
  if (!secPerKm || !isFinite(secPerKm) || secPerKm > 3600) return '—';
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return `${m}:${String(s === 60 ? 0 : s).padStart(2, '0')}`;
}
