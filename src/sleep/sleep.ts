import { readRecords, requestPermission } from 'react-native-health-connect';
import { Storage } from 'expo-sqlite/kv-store';
import {
  getDinnerCalories,
  getSleepJournal,
  getSleepNights,
  getTrainingMinutes,
  SleepFactor,
  SleepJournalRow,
  SleepNightRow,
  upsertSleepNights,
} from '../db/database';
import { ensureClient, getGrantedReadTypes } from '../health/steps';
import { sourceLabel } from '../health/activities';
import { getHeartDays, syncHeart } from '../health/heart';
import { heartSignal, HeartSignal } from '../health/readiness';
import { todayISO } from '../utils/format';

/**
 * Suivi du sommeil.
 * La Galaxy Watch enregistre les nuits dans Samsung Health, qui les publie dans Health Connect
 * (SleepSession, avec les phases éveil / léger / profond / paradoxal). On les copie dans la base locale
 * pour garder l'historique hors-ligne ; les nuits sans montre se saisissent à la main.
 */

// ----- Dates -------------------------------------------------------------------

export function isoOf(d: Date): string {
  const p = (x: number) => (x < 10 ? `0${x}` : String(x));
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function shiftDay(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return isoOf(new Date(y, m - 1, d + delta));
}

export const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
};

export function fmtMin(min: number): string {
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
}

export const minutesToClock = (m: number) => {
  const v = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${Math.floor(v / 60)}h${String(v % 60).padStart(2, '0')}`;
};

// ----- Réglages ------------------------------------------------------------------

export interface SleepPrefs {
  /** Objectif de sommeil (minutes). */
  goalMin: number;
  /** Heure de réveil visée (minutes depuis minuit). */
  wakeMin: number;
  /** Rappel du coucher activé. */
  reminder: boolean;
  /** Le rappel arrive N minutes avant l'heure de coucher conseillée. */
  reminderBefore: number;
}

const PREFS_KEY = 'fittracker.sleep.prefs';
export const DEFAULT_SLEEP_PREFS: SleepPrefs = { goalMin: 450, wakeMin: 7 * 60, reminder: false, reminderBefore: 30 };

export async function readSleepPrefs(): Promise<SleepPrefs> {
  try {
    const raw = await Storage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_SLEEP_PREFS, ...JSON.parse(raw) } : DEFAULT_SLEEP_PREFS;
  } catch {
    return DEFAULT_SLEEP_PREFS;
  }
}

export async function saveSleepPrefs(p: SleepPrefs) {
  await Storage.setItem(PREFS_KEY, JSON.stringify(p));
}

/** Heure de coucher conseillée = réveil − objectif − 15 min d'endormissement. */
export const bedtimeFor = (p: SleepPrefs) => p.wakeMin - p.goalMin - 15;

// ----- Health Connect ----------------------------------------------------------------

/** Phases Health Connect (SleepSessionRecord.STAGE_TYPE_*). */
export type Stage = 'awake' | 'light' | 'deep' | 'rem' | 'sleep';
const STAGE_OF: Record<number, Stage | null> = {
  0: 'sleep', // inconnu → compté comme sommeil
  1: 'awake',
  2: 'sleep',
  3: 'awake', // hors du lit
  4: 'light',
  5: 'deep',
  6: 'rem',
  7: 'awake', // éveillé au lit
};

export interface Segment {
  s: number; // ms depuis le début de la nuit
  e: number;
  st: Stage;
}

export type SleepSyncStatus = 'ok' | 'no_permission' | 'unavailable' | 'error';

/** Sieste : moins de 3 h, commencée entre 10 h et 20 h. */
function isNap(start: Date, durMin: number): boolean {
  const h = start.getHours();
  return durMin < 180 && h >= 10 && h < 20;
}

export function nightFromSession(rec: any): SleepNightRow | null {
  const start = new Date(rec.startTime);
  const end = new Date(rec.endTime);
  const total = (end.getTime() - start.getTime()) / 60000;
  if (!(total > 10)) return null;
  const sum: Record<Stage, number> = { awake: 0, light: 0, deep: 0, rem: 0, sleep: 0 };
  const segs: Segment[] = [];
  const stages: any[] = Array.isArray(rec.stages) ? rec.stages : [];
  for (const st of stages) {
    const kind = STAGE_OF[Number(st.stage)] ?? 'sleep';
    const s = new Date(st.startTime).getTime();
    const e = new Date(st.endTime).getTime();
    if (!(e > s)) continue;
    sum[kind] += (e - s) / 60000;
    segs.push({ s: s - start.getTime(), e: e - start.getTime(), st: kind });
  }
  segs.sort((a, b) => a.s - b.s);
  const asleep = stages.length ? total - sum.awake : total;
  return {
    id: String(rec.metadata?.id ?? `hc_${rec.startTime}`),
    date: isoOf(end),
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    duration_min: Math.round(asleep),
    awake_min: Math.round(sum.awake),
    light_min: Math.round(sum.light),
    deep_min: Math.round(sum.deep),
    rem_min: Math.round(sum.rem),
    stages_json: segs.length ? JSON.stringify(segs) : null,
    nap: isNap(start, total) ? 1 : 0,
    source: 'montre',
    origin: rec.metadata?.dataOrigin ? sourceLabel(rec.metadata.dataOrigin) : 'Health Connect',
  };
}

export async function hasSleepPermission(): Promise<boolean> {
  try {
    return (await getGrantedReadTypes()).has('SleepSession');
  } catch {
    return false;
  }
}

/** Demande l'accès au sommeil (fenêtre Health Connect). */
export async function requestSleepAccess(): Promise<SleepSyncStatus> {
  try {
    if ((await ensureClient()) !== 'ok') return 'unavailable';
    const granted = await requestPermission([{ accessType: 'read', recordType: 'SleepSession' }]);
    return granted.some((p: any) => p.recordType === 'SleepSession') ? 'ok' : 'no_permission';
  } catch {
    return 'error';
  }
}

/** Copie dans la base les nuits des `days` derniers jours. */
export async function syncSleep(days = 35): Promise<{ status: SleepSyncStatus; count: number }> {
  try {
    if ((await ensureClient()) !== 'ok') return { status: 'unavailable', count: 0 };
    if (!(await hasSleepPermission())) return { status: 'no_permission', count: 0 };
    const from = new Date();
    from.setHours(12, 0, 0, 0);
    from.setDate(from.getDate() - days);
    const timeRangeFilter = { operator: 'between' as const, startTime: from.toISOString(), endTime: new Date().toISOString() };
    const recs: any[] = [];
    let pageToken: string | undefined;
    do {
      const page: any = await readRecords('SleepSession', { timeRangeFilter, pageSize: 200, pageToken });
      recs.push(...page.records);
      pageToken = page.pageToken || undefined;
    } while (pageToken);
    const rows = recs.map(nightFromSession).filter((r): r is SleepNightRow => !!r);
    await upsertSleepNights(rows);
    // FC repos et VFC de la nuit, pour la forme du jour.
    await syncHeart(days).catch((e) => console.warn('Heart sync error', e));
    return { status: 'ok', count: rows.length };
  } catch (e) {
    console.warn('Sleep sync error', e);
    return { status: 'error', count: 0 };
  }
}

/** Nuit saisie à la main : coucher et réveil (le réveil est le jour `wakeDate`). */
export async function addManualNight(wakeDate: string, bedMin: number, wakeMin: number) {
  const [y, m, d] = wakeDate.split('-').map(Number);
  const end = new Date(y, m - 1, d, Math.floor(wakeMin / 60), wakeMin % 60);
  let start = new Date(y, m - 1, d, Math.floor(bedMin / 60), bedMin % 60);
  if (start >= end) start = new Date(start.getTime() - 86400000);
  const dur = (end.getTime() - start.getTime()) / 60000;
  await upsertSleepNights([
    {
      id: `manuel_${wakeDate}_${start.toISOString()}`,
      date: wakeDate,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      duration_min: Math.round(dur),
      awake_min: 0,
      light_min: 0,
      deep_min: 0,
      rem_min: 0,
      stages_json: null,
      nap: isNap(start, dur) ? 1 : 0,
      source: 'manuel',
      origin: 'Saisie manuelle',
    },
  ]);
}

// ----- Analyse ---------------------------------------------------------------------

export interface Night extends SleepNightRow {
  segments: Segment[];
  hasStages: boolean;
  /** Durée dans le lit (coucher → réveil). */
  inBedMin: number;
}

export function toNight(r: SleepNightRow): Night {
  let segments: Segment[] = [];
  try {
    segments = r.stages_json ? JSON.parse(r.stages_json) : [];
  } catch {
    segments = [];
  }
  const inBedMin = (new Date(r.end_time).getTime() - new Date(r.start_time).getTime()) / 60000;
  return { ...r, segments, hasStages: r.deep_min + r.light_min + r.rem_min > 0, inBedMin };
}

/**
 * Regroupe les sessions d'un même jour de réveil (une nuit coupée par un réveil donne 2 sessions).
 * Les siestes restent à part.
 */
export function mainNight(rows: Night[]): Night | null {
  const nights = rows.filter((r) => !r.nap);
  if (!nights.length) return null;
  if (nights.length === 1) return nights[0];
  const sorted = [...nights].sort((a, b) => a.start_time.localeCompare(b.start_time));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const t0 = new Date(first.start_time).getTime();
  const segments: Segment[] = [];
  for (const n of sorted) {
    const off = new Date(n.start_time).getTime() - t0;
    for (const s of n.segments) segments.push({ s: s.s + off, e: s.e + off, st: s.st });
  }
  const sum = (k: 'duration_min' | 'awake_min' | 'light_min' | 'deep_min' | 'rem_min') =>
    sorted.reduce((t, n) => t + n[k], 0);
  return {
    ...last,
    id: sorted.map((n) => n.id).join('+'),
    start_time: first.start_time,
    duration_min: sum('duration_min'),
    awake_min: sum('awake_min'),
    light_min: sum('light_min'),
    deep_min: sum('deep_min'),
    rem_min: sum('rem_min'),
    segments,
    hasStages: sorted.some((n) => n.hasStages),
    inBedMin: (new Date(last.end_time).getTime() - t0) / 60000,
  };
}

/** Minutes du coucher rapportées à une échelle continue autour de minuit (22h → -120, 1h → 60). */
export function bedtimeMinutes(n: Night): number {
  const d = new Date(n.start_time);
  let m = d.getHours() * 60 + d.getMinutes();
  if (m > 15 * 60) m -= 1440;
  return m;
}

export function wakeMinutes(n: Night): number {
  const d = new Date(n.end_time);
  return d.getHours() * 60 + d.getMinutes();
}

function stdDev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const avg = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((t, x) => t + (x - avg) ** 2, 0) / xs.length);
}

/** Régularité : 100 si les couchers varient de moins de 15 min, 0 au-delà de 2 h d'écart type. */
export function regularityScore(nights: Night[]): { score: number; spreadMin: number } | null {
  if (nights.length < 3) return null;
  const sd = stdDev(nights.map(bedtimeMinutes));
  const score = Math.round(Math.max(0, Math.min(100, 100 - ((sd - 15) / 105) * 100)));
  return { score, spreadMin: Math.round(sd) };
}

export interface ScoreDetail {
  score: number;
  parts: { label: string; value: number; max: number }[];
}

/**
 * Score de la nuit sur 100.
 * Avec les phases : durée 50, profond + paradoxal 25, continuité 15, régularité 10.
 * Sans phases (saisie manuelle) : durée 75, régularité 25.
 */
export function sleepScore(n: Night, goalMin: number, regularity: number | null): ScoreDetail {
  const ratio = n.duration_min / Math.max(goalMin, 1);
  const durationPart = ratio >= 1 ? (ratio > 1.35 ? Math.max(0.75, 1 - (ratio - 1.35)) : 1) : Math.max(0, (ratio - 0.5) / 0.5);
  const reg = regularity ?? 75;
  if (!n.hasStages) {
    const d = Math.round(durationPart * 75);
    const r = Math.round((reg / 100) * 25);
    return { score: d + r, parts: [{ label: 'Durée', value: d, max: 75 }, { label: 'Régularité', value: r, max: 25 }] };
  }
  const asleep = Math.max(n.duration_min, 1);
  const restorative = (n.deep_min + n.rem_min) / asleep; // idéal ≥ 40 %
  const restPart = Math.min(1, restorative / 0.4);
  const awakeShare = n.awake_min / Math.max(n.inBedMin, 1); // idéal ≤ 5 %
  const contPart = Math.max(0, Math.min(1, 1 - (awakeShare - 0.05) / 0.2));
  const d = Math.round(durationPart * 50);
  const r = Math.round(restPart * 25);
  const c = Math.round(contPart * 15);
  const g = Math.round((reg / 100) * 10);
  return {
    score: d + r + c + g,
    parts: [
      { label: 'Durée', value: d, max: 50 },
      { label: 'Profond + paradoxal', value: r, max: 25 },
      { label: 'Continuité', value: c, max: 15 },
      { label: 'Régularité', value: g, max: 10 },
    ],
  };
}

export function scoreLabel(score: number): string {
  return score >= 85 ? 'Excellente' : score >= 70 ? 'Bonne' : score >= 50 ? 'Correcte' : 'Courte ou agitée';
}

export function scoreColor(score: number): string {
  return score >= 85 ? '#22c55e' : score >= 70 ? '#38bdf8' : score >= 50 ? '#f59e0b' : '#ef4444';
}

export const STAGE_INFO: Record<Stage, { label: string; color: string; level: number }> = {
  awake: { label: 'Éveil', color: '#f59e0b', level: 0 },
  rem: { label: 'Paradoxal', color: '#38bdf8', level: 1 },
  light: { label: 'Léger', color: '#818cf8', level: 2 },
  deep: { label: 'Profond', color: '#4338ca', level: 3 },
  sleep: { label: 'Sommeil', color: '#6366f1', level: 2 },
};

// ----- Récupération ---------------------------------------------------------------------

export interface Recovery {
  score: number;
  label: string;
  advice: string;
  /** Intensité conseillée pour le coach : repos, léger, normal, intense. */
  level: 'repos' | 'léger' | 'normal' | 'intense';
  loadMin: number;
  /** Signaux cardiaques du matin (FC repos, VFC), quand la montre en fournit. */
  heart: HeartSignal | null;
}

/**
 * Forme du jour : sommeil de la nuit (60 %), dette de sommeil (15 %) et charge d'entraînement
 * des 2 jours précédents (25 %). Avec la montre, la VFC (20 %) et la FC repos (10 %) prennent
 * une part du sommeil et de la charge.
 */
export function recoveryIndex(
  night: Night | null,
  nightScore: number | null,
  debtMin: number,
  loadMin: number,
  heart: HeartSignal | null = null
): Recovery | null {
  if (!night || nightScore === null) return null;
  const loadPart = Math.max(0, 1 - Math.max(0, loadMin - 45) / 150); // > 3 h 15 sur 2 jours = charge maxi
  const debtPart = Math.max(0, 1 - debtMin / 420); // 7 h de dette = 0
  const parts: [number, number][] = [
    [nightScore / 100, 60],
    [debtPart, 15],
    [loadPart, 25],
  ];
  if (heart?.hrvPart != null || heart?.rhrPart != null) {
    parts[0][1] = 40;
    parts[2][1] = 15;
    if (heart.hrvPart != null) parts.push([heart.hrvPart, 20]);
    if (heart.rhrPart != null) parts.push([heart.rhrPart, 10]);
  }
  const wsum = parts.reduce((t, [, w]) => t + w, 0);
  const score = Math.round((parts.reduce((t, [v, w]) => t + v * w, 0) / wsum) * 100);
  const base = { score, loadMin, heart };
  if (score >= 80)
    return { ...base, level: 'intense', label: 'Au top', advice: 'Bien récupéré : bon jour pour une séance intense ou un record.' };
  if (score >= 62)
    return { ...base, level: 'normal', label: 'Bonne', advice: 'Récupération correcte : séance normale.' };
  if (score >= 45)
    return { ...base, level: 'léger', label: 'Moyenne', advice: 'Séance légère conseillée : technique, mobilité ou cardio doux.' };
  return { ...base, level: 'repos', label: 'Faible', advice: 'Fatigue accumulée : repos actif (marche, étirements) et coucher tôt ce soir.' };
}

// ----- Corrélations ---------------------------------------------------------------------

export interface Insight {
  emoji: string;
  label: string;
  withAvg: number;
  withoutAvg: number;
  nWith: number;
  nWithout: number;
  /** Écart de score (avec − sans). */
  delta: number;
}

export const JOURNAL_FACTORS: { key: SleepFactor; emoji: string; label: string; insight: string }[] = [
  { key: 'caffeine', emoji: '☕', label: 'Café après 16 h', insight: 'Café après 16 h' },
  { key: 'alcohol', emoji: '🍷', label: 'Alcool', insight: 'Alcool le soir' },
  { key: 'screens', emoji: '📱', label: 'Écrans au lit', insight: 'Écrans au lit' },
  { key: 'stress', emoji: '😰', label: 'Stress', insight: 'Journée stressante' },
  { key: 'late_dinner', emoji: '🌙', label: 'Dîner tardif', insight: 'Dîner tardif' },
];

/** Un dîner au-delà de ce seuil est considéré comme copieux. */
export const HEAVY_DINNER_KCAL = 900;

// ----- Chargement complet pour l'écran -------------------------------------------------------

export interface SleepDay {
  date: string;
  night: Night | null;
  naps: Night[];
  score: number | null;
}

export interface SleepOverview {
  prefs: SleepPrefs;
  days: SleepDay[]; // du plus ancien au plus récent, `range` jours se terminant à `endDate`
  regularity: { score: number; spreadMin: number } | null;
  avgMin: number | null;
  avgScore: number | null;
  debtMin: number; // 7 derniers jours
  recovery: Recovery | null;
  journal: Record<string, SleepJournalRow>;
  insights: Insight[];
  lastNight: SleepDay | null;
}

export async function loadSleepOverview(endDate = todayISO(), range = 30): Promise<SleepOverview> {
  const prefs = await readSleepPrefs();
  const from = shiftDay(endDate, -(range - 1));
  const corrFrom = shiftDay(endDate, -89);
  const [rows, journalRows, dinners, training, heartDays] = await Promise.all([
    getSleepNights(corrFrom, endDate),
    getSleepJournal(shiftDay(corrFrom, -1), endDate),
    getDinnerCalories(shiftDay(corrFrom, -1), endDate),
    getTrainingMinutes(shiftDay(corrFrom, -2), endDate),
    getHeartDays(shiftDay(endDate, -30), endDate).catch(() => []),
  ]);
  const byDate = new Map<string, Night[]>();
  for (const r of rows) {
    const n = toNight(r);
    byDate.set(n.date, [...(byDate.get(n.date) ?? []), n]);
  }
  const allDates: string[] = [];
  for (let d = corrFrom; d <= endDate; d = shiftDay(d, 1)) allDates.push(d);
  const mains = new Map<string, Night>();
  for (const d of allDates) {
    const m = mainNight(byDate.get(d) ?? []);
    if (m) mains.set(d, m);
  }
  // Régularité sur les 14 dernières nuits.
  const recent = allDates.slice(-14).map((d) => mains.get(d)).filter((n): n is Night => !!n);
  const regularity = regularityScore(recent);
  const scoreOf = new Map<string, number>();
  for (const [d, n] of mains) scoreOf.set(d, sleepScore(n, prefs.goalMin, regularity?.score ?? null).score);

  const days: SleepDay[] = allDates.slice(-range).map((d) => ({
    date: d,
    night: mains.get(d) ?? null,
    naps: (byDate.get(d) ?? []).filter((n) => n.nap),
    score: scoreOf.get(d) ?? null,
  }));
  const withNight = days.filter((d) => d.night);
  const last7 = allDates.slice(-7).map((d) => mains.get(d)).filter((n): n is Night => !!n);
  const debtMin = Math.round(last7.reduce((t, n) => t + Math.max(0, prefs.goalMin - n.duration_min), 0));
  const avgMin = withNight.length ? withNight.reduce((t, d) => t + d.night!.duration_min, 0) / withNight.length : null;
  const avgScore = withNight.length ? withNight.reduce((t, d) => t + (d.score ?? 0), 0) / withNight.length : null;

  const lastNight = [...days].reverse().find((d) => d.night) ?? null;
  const today = days[days.length - 1];
  const loadMin = (training[shiftDay(endDate, -1)] ?? 0) + (training[shiftDay(endDate, -2)] ?? 0);
  const heart = heartDays.length && heartDays[heartDays.length - 1].date === endDate ? heartSignal(heartDays) : null;
  const recovery = today?.night ? recoveryIndex(today.night, today.score, debtMin, loadMin, heart) : null;

  const journal: Record<string, SleepJournalRow> = {};
  for (const j of journalRows) journal[j.date] = j;

  // Corrélations : facteur noté la veille au soir (date du coucher = réveil − 1).
  const insights: Insight[] = [];
  const scored = [...scoreOf.entries()];
  const compare = (emoji: string, label: string, test: (wakeDate: string) => boolean | null) => {
    const a: number[] = [];
    const b: number[] = [];
    for (const [d, s] of scored) {
      const t = test(d);
      if (t === null) continue;
      (t ? a : b).push(s);
    }
    if (a.length >= 2 && b.length >= 2) {
      const wa = a.reduce((x, y) => x + y, 0) / a.length;
      const wb = b.reduce((x, y) => x + y, 0) / b.length;
      insights.push({ emoji, label, withAvg: Math.round(wa), withoutAvg: Math.round(wb), nWith: a.length, nWithout: b.length, delta: Math.round(wa - wb) });
    }
  };
  compare('🏋️', "Jour d'entraînement", (d) => (training[shiftDay(d, -1)] ?? 0) >= 20);
  compare('🍽️', `Dîner copieux (> ${HEAVY_DINNER_KCAL} kcal)`, (d) => {
    const k = dinners[shiftDay(d, -1)];
    return k === undefined ? null : k > HEAVY_DINNER_KCAL;
  });
  for (const f of JOURNAL_FACTORS) {
    compare(f.emoji, f.insight, (d) => {
      const j = journal[shiftDay(d, -1)];
      return j ? !!j[f.key] : null;
    });
  }
  insights.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));

  return { prefs, days, regularity, avgMin, avgScore, debtMin, recovery, journal, insights, lastNight };
}

/** Résumé compact pour le coach IA. */
export async function sleepContextLines(): Promise<string[]> {
  try {
    const o = await loadSleepOverview(todayISO(), 7);
    const nights = o.days.filter((d) => d.night);
    if (!nights.length) return [];
    const lines = [
      `Sommeil (objectif ${fmtMin(o.prefs.goalMin)}) : ${nights
        .map((d) => `${d.date.slice(5)} ${fmtMin(d.night!.duration_min)} score ${d.score}`)
        .join(', ')} ; dette sur 7 j ${fmtMin(o.debtMin)}${o.regularity ? ` ; régularité ${o.regularity.score}/100` : ''}.`,
    ];
    if (o.recovery)
      lines.push(
        `Indice de récupération du jour : ${o.recovery.score}/100 (${o.recovery.label}) → intensité conseillée : ${o.recovery.level}. Adapte la séance et le programme en conséquence.`
      );
    return lines;
  } catch {
    return [];
  }
}
