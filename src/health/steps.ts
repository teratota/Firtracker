import { Linking, Platform } from 'react-native';
import {
  aggregateRecord,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  readRecords,
  requestPermission,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';
import { saveSteps } from '../db/database';
import { todayISO } from '../utils/format';
import { isMainProfile } from '../profiles/active';

/**
 * Pas lus dans Health Connect (Android).
 * Samsung Health, Fitbit, Mi Fitness, Garmin… y synchronisent les pas de la montre et du téléphone :
 * on obtient le total de la journée, même quand FitTracker est fermé.
 */

export type HealthStatus =
  | 'ok' // accès autorisé
  | 'no_permission' // Health Connect présent mais accès aux pas non accordé
  | 'unavailable' // Health Connect absent (Android 13 et moins : appli à installer)
  | 'update_required' // Health Connect à mettre à jour
  | 'error';

const HEALTH_CONNECT_PACKAGE = 'com.google.android.apps.healthdata';

/** Toutes les lectures demandées par FitTracker (une seule fenêtre d'autorisation). */
const READ_TYPES = [
  'Steps',
  'ExerciseSession',
  'Distance',
  'ActiveCaloriesBurned',
  'TotalCaloriesBurned',
  'HeartRate',
  'SleepSession',
  'Weight',
  'BodyFat',
  'LeanBodyMass',
  'BodyWaterMass',
  'BasalMetabolicRate',
  'Hydration',
  'RestingHeartRate',
  'HeartRateVariabilityRmssd',
] as const;

export type HealthReadType = (typeof READ_TYPES)[number];

let initialized = false;

export async function ensureClient(): Promise<HealthStatus> {
  if (Platform.OS !== 'android') return 'unavailable';
  // Les données Health Connect sont celles du propriétaire du téléphone.
  if (!isMainProfile()) return 'unavailable';
  const sdk = await getSdkStatus();
  if (sdk === SdkAvailabilityStatus.SDK_UNAVAILABLE) return 'unavailable';
  if (sdk === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'update_required';
  if (!initialized) initialized = await initialize();
  return initialized ? 'ok' : 'unavailable';
}

function hasRead(perms: unknown[], type: HealthReadType): boolean {
  return perms.some((p) => {
    const perm = p as { recordType?: string; accessType?: string };
    return perm.recordType === type && perm.accessType === 'read';
  });
}

const hasStepsRead = (perms: unknown[]) => hasRead(perms, 'Steps');

/** Types de données dont la lecture est autorisée (vide si Health Connect indisponible). */
export async function getGrantedReadTypes(): Promise<Set<HealthReadType>> {
  const granted = new Set<HealthReadType>();
  if ((await ensureClient()) !== 'ok') return granted;
  const perms = await getGrantedPermissions();
  for (const t of READ_TYPES) if (hasRead(perms, t)) granted.add(t);
  return granted;
}

/** Statut courant (sans ouvrir de fenêtre de permission). */
export async function getHealthStatus(): Promise<HealthStatus> {
  try {
    const client = await ensureClient();
    if (client !== 'ok') return client;
    return hasStepsRead(await getGrantedPermissions()) ? 'ok' : 'no_permission';
  } catch (e) {
    console.warn('Health Connect status error', e);
    return 'error';
  }
}

/** Ouvre la fenêtre Health Connect pour autoriser la lecture des pas et des activités. */
export async function requestStepsAccess(): Promise<HealthStatus> {
  try {
    const client = await ensureClient();
    if (client !== 'ok') return client;
    const granted = await requestPermission(READ_TYPES.map((recordType) => ({ accessType: 'read' as const, recordType })));
    return hasStepsRead(granted) || hasRead(granted, 'ExerciseSession') ? 'ok' : 'no_permission';
  } catch (e) {
    console.warn('Health Connect permission error', e);
    return 'error';
  }
}

export function dayRange(iso: string): { startTime: string; endTime: string } {
  const [y, m, d] = iso.split('-').map((v) => parseInt(v, 10));
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const end = new Date(y, m - 1, d + 1, 0, 0, 0, 0);
  const now = new Date();
  return {
    startTime: start.toISOString(),
    endTime: (end > now ? now : end).toISOString(),
  };
}

const ORIGIN_LABELS: Record<string, string> = {
  'com.sec.android.app.shealth': 'Samsung Health',
  'com.google.android.apps.fitness': 'Google Fit',
  'com.google.android.apps.healthdata': 'Téléphone',
  android: 'Téléphone',
  'com.fitbit.FitbitMobile': 'Fitbit',
  'com.garmin.android.apps.connectmobile': 'Garmin',
  'com.xiaomi.wearable': 'Mi Fitness',
  'com.huawei.health': 'Huawei Santé',
};
export const originLabel = (pkg: string) => ORIGIN_LABELS[pkg] ?? pkg.split('.').slice(-1)[0];

export interface StepsDetail {
  steps: number;
  /** Total calculé par Health Connect (dédoublonné selon la priorité des applis). */
  aggregate: number;
  origins: { pkg: string; label: string; steps: number; lastEnd: string | null }[];
  /** Fin du dernier relevé de pas reçu (Samsung Health envoie les pas par paquets). */
  lastEnd: string | null;
}

/**
 * Pas d'un jour (YYYY-MM-DD, heure locale).
 * Le total « agrégé » de Health Connect ne garde, sur chaque créneau, que l'appli prioritaire :
 * si le téléphone passe devant la montre, des pas de la montre disparaissent. On lit donc aussi les
 * relevés bruts par source et on garde le plus grand total d'une même source (sans additionner deux
 * sources, pour ne pas compter deux fois les mêmes pas).
 */
export async function readStepsDetail(iso: string): Promise<StepsDetail> {
  const { startTime, endTime } = dayRange(iso);
  const timeRangeFilter = { operator: 'between' as const, startTime, endTime };
  const agg = await aggregateRecord({ recordType: 'Steps', timeRangeFilter });
  const aggregate = Math.round(agg.COUNT_TOTAL ?? 0);
  const byOrigin = new Map<string, { steps: number; lastEnd: string | null }>();
  try {
    let pageToken: string | undefined;
    for (let page = 0; page < 20; page++) {
      const res: any = await readRecords('Steps', { timeRangeFilter, pageSize: 1000, pageToken });
      for (const r of res.records ?? []) {
        const pkg = String(r?.metadata?.dataOrigin ?? 'inconnu');
        const cur = byOrigin.get(pkg) ?? { steps: 0, lastEnd: null };
        cur.steps += Number(r.count) || 0;
        if (r.endTime && (!cur.lastEnd || r.endTime > cur.lastEnd)) cur.lastEnd = r.endTime;
        byOrigin.set(pkg, cur);
      }
      pageToken = res.pageToken || undefined;
      if (!pageToken) break;
    }
  } catch (e) {
    console.warn('Steps readRecords error', e);
  }
  const origins = [...byOrigin.entries()]
    .map(([pkg, v]) => ({ pkg, label: originLabel(pkg), steps: Math.round(v.steps), lastEnd: v.lastEnd }))
    .sort((a, b) => b.steps - a.steps);
  const best = Math.max(aggregate, origins[0]?.steps ?? 0);
  const lastEnd = origins.reduce<string | null>((m, o) => (o.lastEnd && (!m || o.lastEnd > m) ? o.lastEnd : m), null);
  return { steps: best, aggregate, origins, lastEnd };
}

/** Total de pas d'un jour (YYYY-MM-DD, heure locale) depuis Health Connect. */
export async function readStepsForDate(iso: string): Promise<number> {
  return (await readStepsDetail(iso)).steps;
}

function isoDaysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const pad = (v: number) => (v < 10 ? `0${v}` : String(v));
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export interface StepsSync {
  status: HealthStatus;
  today: number | null;
  week: { date: string; steps: number }[];
  /** Calories dépensées aujourd'hui (actives de préférence), distance en km. */
  energy?: DayEnergy;
  /** Détail des sources pour aujourd'hui. */
  detail?: StepsDetail;
}

export interface DayEnergy {
  kcal: number | null;
  source: 'active' | 'total' | null;
  km: number | null;
}

/** Calories dépensées et distance d'une journée (Samsung Health / montre via Health Connect). */
export async function readEnergyForDate(iso: string): Promise<DayEnergy> {
  const { startTime, endTime } = dayRange(iso);
  const timeRangeFilter = { operator: 'between' as const, startTime, endTime };
  const granted = await getGrantedReadTypes();
  const safe = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn();
    } catch {
      return null;
    }
  };
  let kcal: number | null = null;
  let source: DayEnergy['source'] = null;
  if (granted.has('ActiveCaloriesBurned')) {
    const a = await safe(() => aggregateRecord({ recordType: 'ActiveCaloriesBurned', timeRangeFilter }));
    const v = a?.ACTIVE_CALORIES_TOTAL?.inKilocalories ?? 0;
    if (v > 0) {
      kcal = Math.round(v);
      source = 'active';
    }
  }
  // Pas de repli sur TotalCaloriesBurned : ce total inclut le métabolisme de base (~1 500 kcal/jour)
  // et ne correspond pas aux calories d'activité affichées par Samsung Health.
  let km: number | null = null;
  if (granted.has('Distance')) {
    const d = await safe(() => aggregateRecord({ recordType: 'Distance', timeRangeFilter }));
    const v = d?.DISTANCE?.inKilometers ?? 0;
    if (v > 0) km = Math.round(v * 100) / 100;
  }
  return { kcal, source, km };
}

/**
 * Lit les pas des `days` derniers jours (aujourd'hui inclus), les enregistre dans la base locale
 * et renvoie le résultat. En cas d'accès refusé ou d'erreur, `today` vaut null.
 */
export async function syncSteps(days = 7): Promise<StepsSync> {
  const status = await getHealthStatus();
  if (status !== 'ok') return { status, today: null, week: [] };
  try {
    const dates = Array.from({ length: days }, (_, i) => isoDaysAgo(i));
    const details = await Promise.all(dates.map((d) => readStepsDetail(d)));
    const values = details.map((d) => d.steps);
    await Promise.all(dates.map((d, i) => saveSteps(d, values[i])));
    const week = dates.map((date, i) => ({ date, steps: values[i] })).reverse();
    const energy = await readEnergyForDate(todayISO()).catch(() => undefined);
    const ti = Math.max(0, dates.indexOf(todayISO()));
    return { status, today: values[ti], week, energy, detail: details[ti] };
  } catch (e) {
    console.warn('Health Connect read error', e);
    return { status: 'error', today: null, week: [] };
  }
}

export function openHealthConnect(): void {
  try {
    openHealthConnectSettings();
  } catch {
    Linking.openURL(`market://details?id=${HEALTH_CONNECT_PACKAGE}`).catch(() => undefined);
  }
}

export function installHealthConnect(): void {
  Linking.openURL(`market://details?id=${HEALTH_CONNECT_PACKAGE}`).catch(() =>
    Linking.openURL(`https://play.google.com/store/apps/details?id=${HEALTH_CONNECT_PACKAGE}`)
  );
}
