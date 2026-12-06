import { aggregateRecord, readRecords } from 'react-native-health-connect';
import type { RecordResult } from 'react-native-health-connect';
import {
  getHealthActivityVersions,
  pruneHealthActivities,
  upsertHealthActivities,
} from '../db/database';
import type { HealthActivity, WorkoutCategory } from '../types';
import { ensureClient, getGrantedReadTypes, HealthReadType, HealthStatus } from './steps';

/**
 * Activités physiques lues dans Health Connect (ExerciseSession).
 * Samsung Health y écrit les séances enregistrées sur la Galaxy Watch ou le téléphone.
 */

interface ActivityInfo {
  label: string;
  emoji: string;
  category: WorkoutCategory;
}

const TYPES: Record<number, ActivityInfo> = {
  0: { label: 'Entraînement', emoji: '🏅', category: 'Hybride' },
  2: { label: 'Badminton', emoji: '🏸', category: 'Cardio' },
  5: { label: 'Basketball', emoji: '🏀', category: 'Cardio' },
  8: { label: 'Vélo', emoji: '🚴', category: 'Cardio' },
  9: { label: "Vélo d'appartement", emoji: '🚴', category: 'Cardio' },
  10: { label: 'Boot camp', emoji: '💥', category: 'Hybride' },
  11: { label: 'Boxe', emoji: '🥊', category: 'Hybride' },
  13: { label: 'Callisthénie', emoji: '🤸', category: 'Musculation' },
  16: { label: 'Danse', emoji: '💃', category: 'Cardio' },
  25: { label: 'Elliptique', emoji: '🏃', category: 'Cardio' },
  26: { label: 'Cours collectif', emoji: '👥', category: 'Hybride' },
  32: { label: 'Golf', emoji: '⛳', category: 'Cardio' },
  34: { label: 'Gymnastique', emoji: '🤸', category: 'Hybride' },
  35: { label: 'Handball', emoji: '🤾', category: 'Cardio' },
  36: { label: 'HIIT', emoji: '🔥', category: 'Hybride' },
  37: { label: 'Randonnée', emoji: '🥾', category: 'Cardio' },
  41: { label: 'Corde à sauter', emoji: '🪢', category: 'Cardio' },
  44: { label: 'Arts martiaux', emoji: '🥋', category: 'Hybride' },
  48: { label: 'Pilates', emoji: '🧘', category: 'Hybride' },
  51: { label: 'Escalade', emoji: '🧗', category: 'Hybride' },
  53: { label: 'Aviron', emoji: '🚣', category: 'Cardio' },
  54: { label: 'Rameur', emoji: '🚣', category: 'Cardio' },
  55: { label: 'Rugby', emoji: '🏉', category: 'Cardio' },
  56: { label: 'Course à pied', emoji: '🏃', category: 'Cardio' },
  57: { label: 'Tapis de course', emoji: '🏃', category: 'Cardio' },
  60: { label: 'Patin', emoji: '⛸️', category: 'Cardio' },
  61: { label: 'Ski', emoji: '⛷️', category: 'Cardio' },
  62: { label: 'Snowboard', emoji: '🏂', category: 'Cardio' },
  64: { label: 'Football', emoji: '⚽', category: 'Cardio' },
  66: { label: 'Squash', emoji: '🎾', category: 'Cardio' },
  68: { label: 'Escaliers', emoji: '🪜', category: 'Cardio' },
  69: { label: 'Stepper', emoji: '🪜', category: 'Cardio' },
  70: { label: 'Musculation', emoji: '🏋️', category: 'Musculation' },
  71: { label: 'Étirements', emoji: '🧘', category: 'Hybride' },
  72: { label: 'Surf', emoji: '🏄', category: 'Cardio' },
  73: { label: 'Natation (eau libre)', emoji: '🏊', category: 'Cardio' },
  74: { label: 'Natation (piscine)', emoji: '🏊', category: 'Cardio' },
  75: { label: 'Tennis de table', emoji: '🏓', category: 'Cardio' },
  76: { label: 'Tennis', emoji: '🎾', category: 'Cardio' },
  78: { label: 'Volley-ball', emoji: '🏐', category: 'Cardio' },
  79: { label: 'Marche', emoji: '🚶', category: 'Cardio' },
  81: { label: 'Haltérophilie', emoji: '🏋️', category: 'Musculation' },
  83: { label: 'Yoga', emoji: '🧘', category: 'Hybride' },
};

export function activityInfo(type: number): ActivityInfo {
  return TYPES[type] ?? { label: 'Activité', emoji: '🏅', category: 'Hybride' };
}

/** Titre affiché : titre saisi dans l'appli d'origine, sinon nom du type d'activité. */
export function activityTitle(a: Pick<HealthActivity, 'title' | 'exercise_type'>): string {
  const t = a.title?.trim();
  return t ? t : activityInfo(a.exercise_type).label;
}

const SOURCES: Record<string, string> = {
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.fitbit.FitbitMobile': 'Fitbit',
  'com.garmin.android.apps.connectmobile': 'Garmin Connect',
  'com.mi.health': 'Mi Fitness',
  'com.xiaomi.wearable': 'Mi Fitness',
  'com.huami.watch.hmwatchmanager': 'Zepp',
  'com.strava': 'Strava',
};

export function sourceLabel(pkg: string | null): string {
  if (!pkg) return 'Health Connect';
  return SOURCES[pkg] ?? pkg;
}

function localISODate(d: Date): string {
  const pad = (v: number) => (v < 10 ? `0${v}` : String(v));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch {
    return null;
  }
}

/** Distance, calories et fréquence cardiaque mesurées pendant la séance. */
async function sessionMetrics(
  startTime: string,
  endTime: string,
  granted: Set<HealthReadType>
): Promise<Pick<HealthActivity, 'distance_km' | 'calories' | 'avg_hr' | 'max_hr'>> {
  const timeRangeFilter = { operator: 'between' as const, startTime, endTime };

  const distance = granted.has('Distance')
    ? await safe(() => aggregateRecord({ recordType: 'Distance', timeRangeFilter }))
    : null;
  const active = granted.has('ActiveCaloriesBurned')
    ? await safe(() => aggregateRecord({ recordType: 'ActiveCaloriesBurned', timeRangeFilter }))
    : null;
  const total =
    granted.has('TotalCaloriesBurned') && !(active && active.ACTIVE_CALORIES_TOTAL?.inKilocalories > 0)
      ? await safe(() => aggregateRecord({ recordType: 'TotalCaloriesBurned', timeRangeFilter }))
      : null;
  const hr = granted.has('HeartRate')
    ? await safe(() => aggregateRecord({ recordType: 'HeartRate', timeRangeFilter }))
    : null;

  const km = distance?.DISTANCE?.inKilometers ?? 0;
  const kcal = active?.ACTIVE_CALORIES_TOTAL?.inKilocalories || total?.ENERGY_TOTAL?.inKilocalories || 0;
  return {
    distance_km: km > 0.01 ? Math.round(km * 100) / 100 : null,
    calories: kcal > 0 ? Math.round(kcal) : null,
    avg_hr: hr && hr.BPM_AVG > 0 ? Math.round(hr.BPM_AVG) : null,
    max_hr: hr && hr.BPM_MAX > 0 ? Math.round(hr.BPM_MAX) : null,
  };
}

export interface ActivitiesSync {
  status: HealthStatus;
  imported: number;
  /** Diagnostic : séances trouvées dans Health Connect sur la période, par appli source. */
  found?: number;
  sources?: Record<string, number>;
  lastStart?: string | null;
  error?: string;
}

/**
 * Importe les activités des `days` derniers jours dans la base locale.
 * Les séances déjà importées et non modifiées ne sont pas relues.
 */
export async function syncActivities(days = 30): Promise<ActivitiesSync> {
  try {
    const granted = await getGrantedReadTypes();
    if (!granted.has('ExerciseSession')) {
      return { status: (await ensureClient()) === 'ok' ? 'no_permission' : 'unavailable', imported: 0 };
    }

    const from = new Date();
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() - (days - 1));
    const timeRangeFilter = {
      operator: 'between' as const,
      startTime: from.toISOString(),
      endTime: new Date().toISOString(),
    };

    const sessions: RecordResult<'ExerciseSession'>[] = [];
    let pageToken: string | undefined;
    do {
      const page = await readRecords('ExerciseSession', { timeRangeFilter, pageSize: 200, pageToken });
      sessions.push(...page.records);
      pageToken = page.pageToken || undefined;
    } while (pageToken);

    const known = await getHealthActivityVersions();
    const toSave: HealthActivity[] = [];
    const ids: string[] = [];

    for (const s of sessions) {
      const id = s.metadata?.id ?? `${s.startTime}_${s.exerciseType}`;
      ids.push(id);
      const lastModified = s.metadata?.lastModifiedTime ?? null;
      if (known.has(id) && known.get(id) === lastModified) continue;

      const start = new Date(s.startTime);
      const end = new Date(s.endTime);
      const metrics = (await safe(() => sessionMetrics(s.startTime, s.endTime, granted))) ?? {
        distance_km: null,
        calories: null,
        avg_hr: null,
        max_hr: null,
      };
      toSave.push({
        id,
        date: localISODate(start),
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        exercise_type: s.exerciseType ?? 0,
        title: s.title?.trim() || null,
        duration_min: Math.max(0, Math.round(((end.getTime() - start.getTime()) / 60000) * 10) / 10),
        source: s.metadata?.dataOrigin ?? null,
        last_modified: lastModified,
        ...metrics,
      });
    }

    await upsertHealthActivities(toSave);
    await pruneHealthActivities(localISODate(from), ids);
    const sources: Record<string, number> = {};
    let lastStart: string | null = null;
    for (const s of sessions) {
      const label = sourceLabel(s.metadata?.dataOrigin ?? null);
      sources[label] = (sources[label] ?? 0) + 1;
      if (!lastStart || s.startTime > lastStart) lastStart = s.startTime;
    }
    return { status: 'ok', imported: toSave.length, found: sessions.length, sources, lastStart };
  } catch (e) {
    console.warn('Health Connect activities error', e);
    return { status: 'error', imported: 0, error: String(e) };
  }
}
