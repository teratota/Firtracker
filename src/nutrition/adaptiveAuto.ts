import { Storage } from 'expo-sqlite/kv-store';
import { getBodyMeasures, readWeightGoal, weightTrend } from '../body/body';
import { getDailyCalories, getSettings, updateSettings } from '../db/database';
import { isoDaysAgo, todayISO } from '../utils/format';
import { adaptiveTarget, AdaptiveTarget, estimateExpenditure, Expenditure, isoWeek } from './adaptive';
import type { UserSettings } from '../types';

const KEY = 'fittracker.adaptive';
/** Écart maximal appliqué automatiquement en une semaine. */
const AUTO_MAX_STEP = 250;

export interface AdaptivePrefs {
  /** Réajuste l'objectif tout seul, une fois par semaine. */
  auto: boolean;
  /** Dernière semaine ISO où l'objectif a été réajusté automatiquement. */
  lastWeek: string | null;
  lastChange: { from: number; to: number; date: string } | null;
}

const DEFAULT: AdaptivePrefs = { auto: false, lastWeek: null, lastChange: null };

export async function readAdaptivePrefs(): Promise<AdaptivePrefs> {
  try {
    const raw = await Storage.getItem(KEY);
    return raw ? { ...DEFAULT, ...JSON.parse(raw) } : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

export async function saveAdaptivePrefs(p: AdaptivePrefs) {
  await Storage.setItem(KEY, JSON.stringify(p));
}

export interface AdaptiveState {
  exp: Expenditure | null;
  advice: AdaptiveTarget | null;
  settings: UserSettings;
}

/** Calcule la dépense réelle et l'objectif conseillé (sans rien modifier). */
export async function computeAdaptive(maxStep = Infinity): Promise<AdaptiveState> {
  const [measures, goal, settings, intake] = await Promise.all([
    getBodyMeasures(),
    readWeightGoal(),
    getSettings(),
    getDailyCalories(isoDaysAgo(30), todayISO()),
  ]);
  const trend = weightTrend(measures);
  // On exclut aujourd'hui (journée en cours, pas encore complète).
  const past = trend.filter((p) => p.date < todayISO());
  const exp = estimateExpenditure(past, intake);
  const trendNow = trend.length ? trend[trend.length - 1].trend : null;
  const advice = exp && trendNow !== null ? adaptiveTarget(exp, goal, trendNow, settings.target_calories, maxStep) : null;
  return { exp, advice, settings };
}

/** Change l'objectif calorique : glucides et lipides suivent, protéines inchangées. */
export async function applyCalorieTarget(settings: UserSettings, target: number) {
  const ratio = target / Math.max(settings.target_calories, 1);
  await updateSettings({
    ...settings,
    target_calories: target,
    target_carbs: Math.round(settings.target_carbs * ratio),
    target_fats: Math.round(settings.target_fats * ratio),
  });
}

/**
 * Au démarrage : si le mode automatique est actif et qu'on n'a pas encore réajusté cette semaine,
 * applique le nouvel objectif (±250 kcal au plus). Retourne le changement fait, sinon null.
 */
export async function runAdaptiveAuto(): Promise<{ from: number; to: number } | null> {
  const prefs = await readAdaptivePrefs();
  const week = isoWeek();
  if (!prefs.auto || prefs.lastWeek === week) return null;
  const { advice, settings } = await computeAdaptive(AUTO_MAX_STEP);
  if (!advice) return null;
  const change = { from: settings.target_calories, to: advice.target };
  const applied = Math.abs(change.to - change.from) >= 50;
  if (applied) await applyCalorieTarget(settings, advice.target);
  await saveAdaptivePrefs({ ...prefs, lastWeek: week, lastChange: applied ? { ...change, date: todayISO() } : prefs.lastChange });
  return applied ? change : null;
}
