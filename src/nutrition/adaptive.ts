import type { TrendPoint, WeightGoal } from '../body/body';

/**
 * Objectif calorique adaptatif : on mesure la vraie dépense à partir de ce que tu manges
 * et de l'évolution de ta tendance de poids (1 kg ≈ 7 700 kcal), puis on en déduit l'objectif
 * qui donne le rythme visé. Sans dépendance (testé par scripts/test-adaptive.ts).
 */

export const KCAL_PER_KG = 7700;
/** En dessous, la journée est considérée comme mal saisie et ignorée. */
export const MIN_LOGGED_KCAL = 800;

export interface Expenditure {
  /** Dépense journalière estimée (kcal). */
  tdee: number;
  /** Apport moyen les jours saisis (kcal). */
  avgIntake: number;
  /** Nombre de jours bien saisis utilisés. */
  loggedDays: number;
  /** Rythme de la tendance sur la période (kg/sem). */
  rate: number;
  days: number;
}

export function estimateExpenditure(trend: TrendPoint[], intake: Record<string, number>, days = 21): Expenditure | null {
  const pts = trend.slice(-days);
  if (pts.length < 14) return null;
  if (pts.filter((p) => p.weight !== null).length < 5) return null;
  const logged = pts.map((p) => intake[p.date] ?? 0).filter((k) => k >= MIN_LOGGED_KCAL);
  if (logged.length < 10) return null;
  const avgIntake = logged.reduce((t, k) => t + k, 0) / logged.length;
  const span = pts.length - 1;
  const deltaKg = pts[pts.length - 1].trend - pts[0].trend;
  const storedPerDay = (deltaKg * KCAL_PER_KG) / span;
  const tdee = Math.round(avgIntake - storedPerDay);
  if (tdee < 1000 || tdee > 6000) return null;
  return { tdee, avgIntake: Math.round(avgIntake), loggedDays: logged.length, rate: Math.round((deltaKg / span) * 7 * 100) / 100, days: pts.length };
}

/** Rythme réellement visé (0 en maintien ou quand on est à moins de 0,5 kg du poids cible). */
export function wantedRate(goal: WeightGoal, trendNow: number): number {
  if (goal.target === null || Math.abs(goal.target - trendNow) < 0.5) return 0;
  const r = Math.abs(goal.rate);
  return goal.target < trendNow ? -r : r;
}

export interface AdaptiveTarget {
  target: number;
  wanted: number;
  text: string;
}

/**
 * Objectif = dépense + rythme visé × 7 700 / 7, arrondi à 50 kcal, au moins 1 200 kcal.
 * `maxStep` limite l'écart avec l'objectif actuel (prudence en mode automatique).
 */
export function adaptiveTarget(exp: Expenditure, goal: WeightGoal, trendNow: number, current: number, maxStep = Infinity): AdaptiveTarget {
  const wanted = wantedRate(goal, trendNow);
  let target = Math.round((exp.tdee + (wanted * KCAL_PER_KG) / 7) / 50) * 50;
  target = Math.max(current - maxStep, Math.min(current + maxStep, target));
  target = Math.max(1200, Math.round(target));
  const sign = (x: number) => (x > 0 ? '+' : '');
  const goalTxt = wanted === 0 ? 'pour te maintenir' : `pour ${sign(wanted)}${wanted.toFixed(2).replace('.', ',')} kg/sem`;
  const text = `Ta dépense réelle est d'environ ${exp.tdee} kcal/jour (${exp.avgIntake} kcal mangées en moyenne, ${sign(exp.rate)}${exp.rate.toFixed(2).replace('.', ',')} kg/sem sur ${exp.days} jours). Objectif ${goalTxt} : ${target} kcal.`;
  return { target, wanted, text };
}

/** Semaine ISO « 2026-W50 » (le réajustement automatique se fait une fois par semaine). */
export function isoWeek(d: Date = new Date()): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const w = Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${w < 10 ? '0' : ''}${w}`;
}
