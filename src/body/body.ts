import { readRecords } from 'react-native-health-connect';
import { Storage } from 'expo-sqlite/kv-store';
import { getDb, getSettings, updateSettings } from '../db/database';
import { ensureClient, getGrantedReadTypes } from '../health/steps';
import { todayISO } from '../utils/format';

/** Poids, masse grasse et mensurations : une ligne par jour. */
export interface BodyMeasure {
  date: string;
  weight_kg: number | null;
  body_fat: number | null;
  waist_cm: number | null;
  hips_cm: number | null;
  chest_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  neck_cm: number | null;
  lean_kg: number | null;
  water_kg: number | null;
  bmr: number | null;
  source: string;
}

export type MeasureKey = 'waist_cm' | 'hips_cm' | 'neck_cm' | 'chest_cm' | 'arm_cm' | 'thigh_cm' | 'body_fat';
export const MEASURES: { key: MeasureKey; label: string; unit: string }[] = [
  { key: 'waist_cm', label: 'Tour de taille', unit: 'cm' },
  { key: 'hips_cm', label: 'Hanches', unit: 'cm' },
  { key: 'neck_cm', label: 'Tour de cou', unit: 'cm' },
  { key: 'chest_cm', label: 'Poitrine', unit: 'cm' },
  { key: 'arm_cm', label: 'Bras', unit: 'cm' },
  { key: 'thigh_cm', label: 'Cuisse', unit: 'cm' },
  { key: 'body_fat', label: 'Masse grasse', unit: '%' },
];

export async function getBodyMeasures(from = '0000-00-00'): Promise<BodyMeasure[]> {
  const db = await getDb();
  return db.getAllAsync<BodyMeasure>('SELECT * FROM body_measures WHERE date >= ? ORDER BY date ASC', [from]);
}

/** Enregistre les valeurs fournies pour ce jour (les autres colonnes sont conservées). */
export async function saveBodyMeasure(date: string, values: Partial<Omit<BodyMeasure, 'date'>>) {
  const db = await getDb();
  await db.runAsync("INSERT OR IGNORE INTO body_measures (date, source) VALUES (?, 'manuel')", [date]);
  const keys = Object.keys(values).filter((k) => (values as any)[k] !== undefined);
  if (keys.length) {
    await db.runAsync(
      `UPDATE body_measures SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE date = ?`,
      [...keys.map((k) => (values as any)[k]), date]
    );
  }
  if (values.weight_kg) await syncProfileWeight();
}

export async function deleteBodyMeasure(date: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM body_measures WHERE date = ?', [date]);
}

/** Recopie le dernier poids connu dans le profil (utilisé pour les kcal des séances, l'eau…). */
async function syncProfileWeight() {
  const db = await getDb();
  const last = await db.getFirstAsync<{ weight_kg: number }>(
    'SELECT weight_kg FROM body_measures WHERE weight_kg IS NOT NULL ORDER BY date DESC LIMIT 1'
  );
  if (!last?.weight_kg) return;
  const s = await getSettings();
  if (Math.abs(s.body_weight_kg - last.weight_kg) >= 0.05) await updateSettings({ ...s, body_weight_kg: Math.round(last.weight_kg * 10) / 10 });
}

/** Pesées d'une balance connectée / de la montre (Health Connect : Weight, BodyFat). */
export async function syncBodyFromHealth(days = 120): Promise<number> {
  try {
    if ((await ensureClient()) !== 'ok') return 0;
    const granted = await getGrantedReadTypes();
    const from = new Date(Date.now() - days * 86400000).toISOString();
    const timeRangeFilter = { operator: 'between' as const, startTime: from, endTime: new Date().toISOString() };
    const db = await getDb();
    let n = 0;
    const day = (t: string) => {
      const d = new Date(t);
      const p = (x: number) => (x < 10 ? `0${x}` : String(x));
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    };
    if (granted.has('Weight')) {
      const res: any = await readRecords('Weight', { timeRangeFilter });
      for (const r of res.records ?? []) {
        const kg = r.weight?.inKilograms;
        if (!kg) continue;
        await db.runAsync(
          `INSERT INTO body_measures (date, weight_kg, source) VALUES (?, ?, 'montre')
           ON CONFLICT(date) DO UPDATE SET weight_kg = excluded.weight_kg WHERE body_measures.source != 'manuel' OR body_measures.weight_kg IS NULL`,
          [day(r.time), Math.round(kg * 10) / 10]
        );
        n++;
      }
    }
    if (granted.has('BodyFat')) {
      const res: any = await readRecords('BodyFat', { timeRangeFilter });
      for (const r of res.records ?? []) {
        const pct = r.percentage?.value ?? r.percentage;
        if (typeof pct !== 'number') continue;
        await db.runAsync(
          `INSERT INTO body_measures (date, body_fat, source) VALUES (?, ?, 'montre')
           ON CONFLICT(date) DO UPDATE SET body_fat = COALESCE(body_measures.body_fat, excluded.body_fat)`,
          [day(r.time), Math.round(pct * 10) / 10]
        );
      }
    }
    // Composition corporelle de la montre (Samsung Health → Health Connect).
    const extra: { type: 'LeanBodyMass' | 'BodyWaterMass' | 'BasalMetabolicRate'; col: string; val: (r: any) => number | null }[] = [
      { type: 'LeanBodyMass', col: 'lean_kg', val: (r) => r.mass?.inKilograms ?? null },
      { type: 'BodyWaterMass', col: 'water_kg', val: (r) => r.mass?.inKilograms ?? null },
      { type: 'BasalMetabolicRate', col: 'bmr', val: (r) => r.basalMetabolicRate?.inKilocaloriesPerDay ?? null },
    ];
    for (const x of extra) {
      if (!granted.has(x.type)) continue;
      const res: any = await readRecords(x.type, { timeRangeFilter });
      for (const r of res.records ?? []) {
        const v = x.val(r);
        if (typeof v !== 'number' || !isFinite(v) || v <= 0) continue;
        await db.runAsync(
          `INSERT INTO body_measures (date, ${x.col}, source) VALUES (?, ?, 'montre')
           ON CONFLICT(date) DO UPDATE SET ${x.col} = excluded.${x.col}`,
          [day(r.time), Math.round(v * 10) / 10]
        );
      }
    }
    if (n) await syncProfileWeight();
    return n;
  } catch (e) {
    console.warn('Body sync error', e);
    return 0;
  }
}

// ----- Objectif et analyse ------------------------------------------------------------

const GOAL_KEY = 'fittracker.body.goal';
export interface WeightGoal {
  /** Poids visé (kg), null = maintien. */
  target: number | null;
  /** Rythme visé en kg par semaine (négatif = perte). */
  rate: number;
}

export async function readWeightGoal(): Promise<WeightGoal> {
  try {
    const raw = await Storage.getItem(GOAL_KEY);
    return raw ? JSON.parse(raw) : { target: null, rate: -0.5 };
  } catch {
    return { target: null, rate: -0.5 };
  }
}

export async function saveWeightGoal(g: WeightGoal) {
  await Storage.setItem(GOAL_KEY, JSON.stringify(g));
}

export interface TrendPoint {
  date: string;
  weight: number | null;
  trend: number;
}

const dayMs = 86400000;
const toTime = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
};

/**
 * Moyenne lissée (exponentielle, 10 % par jour) : gomme les variations d'eau et de digestion
 * pour montrer la vraie tendance. Les jours sans pesée reprennent la dernière tendance.
 */
export function weightTrend(measures: BodyMeasure[]): TrendPoint[] {
  const ws = measures.filter((m) => m.weight_kg);
  if (!ws.length) return [];
  const out: TrendPoint[] = [];
  let trend = ws[0].weight_kg!;
  const byDate = new Map(ws.map((m) => [m.date, m.weight_kg!]));
  const end = toTime(todayISO());
  const p = (x: number) => (x < 10 ? `0${x}` : String(x));
  const [y0, m0, d0] = ws[0].date.split('-').map(Number);
  for (let i = 0; ; i++) {
    const d = new Date(y0, m0 - 1, d0 + i);
    if (d.getTime() > end) break;
    const iso = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const w = byDate.get(iso) ?? null;
    if (w !== null) trend = trend + 0.1 * (w - trend);
    out.push({ date: iso, weight: w, trend: Math.round(trend * 100) / 100 });
  }
  return out;
}

/** Pente de la tendance sur les `days` derniers jours, en kg par semaine. */
export function weeklyRate(points: TrendPoint[], days = 21): number | null {
  const pts = points.slice(-days);
  const weighed = pts.filter((p) => p.weight !== null).length;
  if (pts.length < 10 || weighed < 4) return null;
  const n = pts.length;
  const xs = pts.map((_, i) => i);
  const mx = (n - 1) / 2;
  const my = pts.reduce((t, p) => t + p.trend, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (pts[i].trend - my);
    den += (xs[i] - mx) ** 2;
  }
  return den ? Math.round((num / den) * 7 * 100) / 100 : null;
}

export interface CalorieAdvice {
  current: number;
  suggested: number;
  /** Écart entre le rythme réel et le rythme visé (kg/sem). */
  gap: number;
  text: string;
}

/**
 * Ajuste l'objectif calorique d'après la tendance réelle : 1 kg ≈ 7 700 kcal.
 * Si tu perds moins vite que prévu, l'objectif baisse (et inversement), par paliers de 50 kcal, max ±300.
 */
export function calorieAdvice(rate: number | null, goal: WeightGoal, currentTarget: number, trendNow: number | null): CalorieAdvice | null {
  if (rate === null || trendNow === null) return null;
  let wanted = goal.rate;
  if (goal.target === null) wanted = 0;
  else if (Math.abs(goal.target - trendNow) < 0.5) wanted = 0;
  else if ((goal.target < trendNow && wanted > 0) || (goal.target > trendNow && wanted < 0)) wanted = -wanted;
  const gap = rate - wanted; // > 0 : on prend plus (ou perd moins) que prévu
  let delta = Math.round(((-gap * 7700) / 7) / 50) * 50;
  delta = Math.max(-300, Math.min(300, delta));
  const suggested = Math.max(1200, currentTarget + delta);
  const sign = (x: number) => (x > 0 ? '+' : '');
  const text =
    Math.abs(delta) < 50
      ? `Ton rythme (${sign(rate)}${rate.toFixed(2)} kg/sem) colle à l'objectif : garde ${currentTarget} kcal.`
      : `Rythme réel ${sign(rate)}${rate.toFixed(2)} kg/sem pour ${sign(wanted)}${wanted.toFixed(2)} visé : passe à ${suggested} kcal (${sign(delta)}${delta}).`;
  return { current: currentTarget, suggested, gap, text };
}

/** Date estimée pour atteindre le poids visé au rythme actuel. */
export function goalEta(trendNow: number, target: number, rate: number | null): string | null {
  if (!rate || Math.abs(rate) < 0.05) return null;
  const weeks = (target - trendNow) / rate;
  if (weeks <= 0 || weeks > 104) return null;
  const d = new Date(Date.now() + weeks * 7 * dayMs);
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

// ----- Composition corporelle ----------------------------------------------------------------

export interface BodyProfile {
  sex: 'homme' | 'femme' | null;
  heightCm: number | null;
}

const PROFILE_KEY = 'fittracker.body.profile';

export async function readBodyProfile(): Promise<BodyProfile> {
  try {
    const raw = await Storage.getItem(PROFILE_KEY);
    return raw ? { sex: null, heightCm: null, ...JSON.parse(raw) } : { sex: null, heightCm: null };
  } catch {
    return { sex: null, heightCm: null };
  }
}

export async function saveBodyProfile(p: BodyProfile) {
  await Storage.setItem(PROFILE_KEY, JSON.stringify(p));
}

/**
 * Masse grasse par la méthode de l'US Navy (mètre ruban) :
 * homme : cou, taille ; femme : cou, taille, hanches ; + la taille (hauteur).
 * Précision habituelle : ± 3 à 4 points par rapport à une mesure de référence.
 */
export function navyBodyFat(p: BodyProfile, waist: number | null, neck: number | null, hips: number | null): number | null {
  if (!p.sex || !p.heightCm || !waist || !neck) return null;
  const h = p.heightCm;
  let bf: number;
  if (p.sex === 'homme') {
    if (waist - neck <= 0) return null;
    bf = 495 / (1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(h)) - 450;
  } else {
    if (!hips || waist + hips - neck <= 0) return null;
    bf = 495 / (1.29579 - 0.35004 * Math.log10(waist + hips - neck) + 0.221 * Math.log10(h)) - 450;
  }
  return bf > 2 && bf < 60 ? Math.round(bf * 10) / 10 : null;
}

/** Dernière valeur connue d'une colonne (et sa date). */
export function lastOf<K extends keyof BodyMeasure>(m: BodyMeasure[], k: K): { v: number; date: string } | null {
  for (let i = m.length - 1; i >= 0; i--) {
    const v = m[i][k];
    if (typeof v === 'number') return { v, date: m[i].date };
  }
  return null;
}

export interface Composition {
  weight: number | null;
  watchFat: { v: number; date: string } | null;
  navyFat: { v: number; date: string } | null;
  /** Estimation combinée (moyenne des sources disponibles, montre pondérée ×2). */
  fat: number | null;
  fatKg: number | null;
  leanKg: number | null;
  leanSource: 'montre' | 'calcul' | null;
  waterKg: { v: number; date: string } | null;
  bmr: { v: number; date: string } | null;
  ffmi: number | null;
  history: { date: string; watch: number | null; navy: number | null }[];
}

export function composition(m: BodyMeasure[], p: BodyProfile): Composition {
  const weightRow = lastOf(m, 'weight_kg');
  const weight = weightRow?.v ?? null;
  const watchFat = lastOf(m, 'body_fat');
  // US Navy avec les dernières mensurations connues.
  const waist = lastOf(m, 'waist_cm');
  const neck = lastOf(m, 'neck_cm');
  const hips = lastOf(m, 'hips_cm');
  const navyV = navyBodyFat(p, waist?.v ?? null, neck?.v ?? null, hips?.v ?? null);
  const navyFat = navyV !== null ? { v: navyV, date: [waist?.date, neck?.date].sort().pop()! } : null;
  const parts: number[] = [];
  if (watchFat) parts.push(watchFat.v, watchFat.v);
  if (navyFat) parts.push(navyFat.v);
  const fat = parts.length ? Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 10) / 10 : null;
  const fatKg = fat !== null && weight ? Math.round(((weight * fat) / 100) * 10) / 10 : null;
  const watchLean = lastOf(m, 'lean_kg');
  const leanKg = watchLean ? watchLean.v : fatKg !== null && weight ? Math.round((weight - fatKg) * 10) / 10 : null;
  const ffmi = leanKg && p.heightCm ? Math.round((leanKg / (p.heightCm / 100) ** 2) * 10) / 10 : null;

  // Historique : masse grasse montre et US Navy (mensurations du jour ou dernières connues).
  const history: Composition['history'] = [];
  let w: number | null = null;
  let n: number | null = null;
  let h: number | null = null;
  for (const row of m) {
    if (row.waist_cm) w = row.waist_cm;
    if (row.neck_cm) n = row.neck_cm;
    if (row.hips_cm) h = row.hips_cm;
    const navy = row.waist_cm || row.neck_cm || row.hips_cm ? navyBodyFat(p, w, n, h) : null;
    if (row.body_fat || navy) history.push({ date: row.date, watch: row.body_fat, navy });
  }
  return {
    weight,
    watchFat,
    navyFat,
    fat,
    fatKg,
    leanKg,
    leanSource: watchLean ? 'montre' : leanKg ? 'calcul' : null,
    waterKg: lastOf(m, 'water_kg'),
    bmr: lastOf(m, 'bmr'),
    ffmi,
    history,
  };
}

/** Repères indicatifs de masse grasse (adulte). */
export function fatCategory(fat: number, sex: BodyProfile['sex']): string {
  const t = sex === 'femme' ? [14, 21, 25, 32] : [6, 14, 18, 25];
  return fat < t[0] ? 'Très sec' : fat < t[1] ? 'Athlétique' : fat < t[2] ? 'Forme' : fat < t[3] ? 'Moyenne' : 'Élevée';
}
