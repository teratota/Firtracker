import React from 'react';
import { requestWidgetUpdate, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { getNutritionTotals, getSettings, getSteps, getDb } from '../db/database';
import { readStepsForDate } from '../health/steps';
import { getWaterByDate, waterGoal } from '../water/water';
import { isLight } from '../theme';
import { todayISO } from '../utils/format';
import { FitWidget, WidgetData } from './FitWidget';

export const WIDGET_NAME = 'FitTracker';

async function buildData(): Promise<WidgetData> {
  const today = todayISO();
  const s = await getSettings();
  let steps = await getSteps(today).catch(() => 0);
  try {
    steps = Math.max(steps, await readStepsForDate(today));
  } catch {
    /* Health Connect indisponible en arrière-plan : on garde la valeur enregistrée */
  }
  const totals = await getNutritionTotals(today);
  const db = await getDb();
  const night = await db.getFirstAsync<{ m: number }>('SELECT SUM(duration_min) AS m FROM sleep_nights WHERE date = ? AND nap = 0', [today]);
  const sleepMin = night?.m ?? 0;
  const water = (await getWaterByDate(today, today))[today] ?? 0;
  const goal = (await waterGoal(today)).goal;
  const streakRow = await db.getFirstAsync<{ v: string | null }>("SELECT value AS v FROM kv_widget WHERE key = 'streak'").catch(() => null);
  return {
    steps,
    stepsGoal: s.target_steps,
    kcalLeft: Math.round(s.target_calories - totals.calories),
    sleep: sleepMin ? `${Math.floor(sleepMin / 60)}h${String(Math.round(sleepMin % 60)).padStart(2, '0')}` : '—',
    waterL: `${(water / 1000).toFixed(1).replace('.', ',')} L`,
    waterPct: Math.round((water / Math.max(goal, 1)) * 100),
    streak: Number(streakRow?.v ?? 0) || 0,
    dark: !isLight,
  };
}

const EMPTY: WidgetData = { steps: 0, stepsGoal: 8000, kcalLeft: 0, sleep: '—', waterL: '0 L', waterPct: 0, streak: 0, dark: true };

async function render(): Promise<React.JSX.Element> {
  try {
    return <FitWidget d={await buildData()} />;
  } catch {
    return <FitWidget d={EMPTY} />;
  }
}

/** Appelée par Android (ajout, mise à jour toutes les 30 min, clic). */
export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
    case 'WIDGET_CLICK':
      props.renderWidget(await render());
      break;
    default:
      break;
  }
}

/** Depuis l'appli : rafraîchit le widget (après une séance, un repas, de l'eau…). */
export async function refreshWidget(streak?: number) {
  try {
    if (streak !== undefined) {
      const db = await getDb();
      await db.execAsync('CREATE TABLE IF NOT EXISTS kv_widget (key TEXT PRIMARY KEY, value TEXT)');
      await db.runAsync("INSERT OR REPLACE INTO kv_widget (key, value) VALUES ('streak', ?)", [String(streak)]);
    }
    await requestWidgetUpdate({ widgetName: WIDGET_NAME, renderWidget: () => render() as any });
  } catch {
    /* pas de widget posé */
  }
}
