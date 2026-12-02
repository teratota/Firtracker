import React, { useCallback, useState } from 'react';
import MascotBubble from '../components/MascotBubble';
import { coachMessage } from '../mascots/reactions';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getHealthActivitiesByDate, getNutritionTotals, getSettings, getWorkoutsByDate } from '../db/database';
import { syncActivities } from '../health/activities';
import HealthActivityCard from '../components/HealthActivityCard';
import { Card, EmptyText, ProgressBar, Screen, SectionTitle } from '../components/ui';
import WorkoutCard from '../components/WorkoutCard';
import StepsCard from '../components/StepsCard';
import { DEFAULT_TARGET_STEPS } from '../db/database';
import { colors, spacing } from '../theme';
import type { HealthActivity, NutritionTotals, UserSettings, WorkoutWithSets } from '../types';
import { fmt, formatLongDate, todayISO } from '../utils/format';

const EMPTY_TOTALS: NutritionTotals = { calories: 0, protein_g: 0, carbs_g: 0, fats_g: 0 };

export default function DashboardScreen() {
  const [date, setDate] = useState(todayISO());
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [totals, setTotals] = useState<NutritionTotals>(EMPTY_TOTALS);
  const [workouts, setWorkouts] = useState<WorkoutWithSets[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [stepsRefresh, setStepsRefresh] = useState(0);
  const [activities, setActivities] = useState<HealthActivity[]>([]);

  const load = useCallback(async () => {
    const today = todayISO();
    const [s, t, w] = await Promise.all([getSettings(), getNutritionTotals(today), getWorkoutsByDate(today)]);
    setDate(today);
    setSettings(s);
    setTotals(t);
    setWorkouts(w);
    setActivities(await getHealthActivitiesByDate(today));
    // Synchro Health Connect en arrière-plan, puis rafraîchissement de la liste du jour.
    syncActivities(7)
      .then(async (r) => {
        if (r.status === 'ok') setActivities(await getHealthActivitiesByDate(todayISO()));
      })
      .catch(() => undefined);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch((e) => console.warn('Dashboard load error', e));
    }, [load])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setStepsRefresh((n) => n + 1);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const remaining = settings ? settings.target_calories - totals.calories : 0;
  const totalSets = workouts.reduce((acc, w) => acc + w.sets.length, 0);
  const sessionsCount = workouts.length + activities.length;
  const activeMinutes = Math.round(activities.reduce((acc, a) => acc + a.duration_min, 0));
  const burned = Math.round(
    workouts.reduce((acc, w) => acc + (w.calories ?? 0), 0) + activities.reduce((acc, a) => acc + (a.calories ?? 0), 0)
  );

  const coach = coachMessage({
    hour: new Date().getHours(),
    consumed: Math.round(totals.calories),
    target: settings?.target_calories ?? 0,
    sets: totalSets,
    sessions: sessionsCount,
    burned,
  });

  return (
    <Screen title="Aujourd'hui" subtitle={formatLongDate(date)} refreshing={refreshing} onRefresh={onRefresh}>
      <MascotBubble
        key={`${coach.mood}-${coach.text}`}
        mood={coach.mood}
        text={coach.text}
        size={92}
        style={styles.coach}
      />
      <Card>
        <Text style={styles.cardTitle}>Nourriture</Text>
        <View style={styles.kcalRow}>
          <View>
            <Text style={styles.kcalBig}>{Math.round(totals.calories)}</Text>
            <Text style={styles.kcalLabel}>kcal consommées</Text>
          </View>
          <View style={styles.kcalRight}>
            <Text style={[styles.kcalRemaining, { color: remaining >= 0 ? colors.success : colors.warning }]}>
              {remaining >= 0 ? `${Math.round(remaining)}` : `+${Math.round(-remaining)}`}
            </Text>
            <Text style={styles.kcalLabel}>{remaining >= 0 ? 'kcal restantes' : 'kcal au-dessus'}</Text>
          </View>
        </View>
      </Card>

      <SectionTitle>Pas</SectionTitle>
      <StepsCard
        target={settings?.target_steps ?? DEFAULT_TARGET_STEPS}
        refreshToken={stepsRefresh}
        weightKg={settings?.body_weight_kg}
      />

      <SectionTitle>Objectifs nutritionnels</SectionTitle>
      <Card>
        {settings ? (
          <>
            <ProgressBar
              label="Calories"
              current={totals.calories}
              target={settings.target_calories}
              unit="kcal"
              color={colors.calories}
            />
            <ProgressBar
              label="Protéines"
              current={totals.protein_g}
              target={settings.target_protein}
              unit="g"
              color={colors.protein}
            />
            <ProgressBar
              label="Glucides"
              current={totals.carbs_g}
              target={settings.target_carbs}
              unit="g"
              color={colors.carbs}
            />
            <ProgressBar
              label="Lipides"
              current={totals.fats_g}
              target={settings.target_fats}
              unit="g"
              color={colors.fats}
            />
          </>
        ) : (
          <EmptyText>Chargement…</EmptyText>
        )}
      </Card>

      <SectionTitle
        right={
          sessionsCount > 0 ? (
            <Text style={styles.summary}>
              {sessionsCount} séance{sessionsCount > 1 ? 's' : ''}
              {totalSets > 0 ? ` · ${totalSets} série${totalSets > 1 ? 's' : ''}` : ''}
              {activeMinutes > 0 ? ` · ${activeMinutes} min` : ''}
              {burned > 0 ? ` · ${burned} kcal` : ''}
            </Text>
          ) : null
        }
      >
        Entraînement du jour
      </SectionTitle>
      {sessionsCount === 0 ? (
        <Card>
          <EmptyText>Aucune séance enregistrée aujourd'hui. Direction l'onglet Entraînement 💪</EmptyText>
        </Card>
      ) : (
        <>
          {activities.map((a) => (
            <HealthActivityCard key={a.id} activity={a} showDate={false} />
          ))}
          {workouts.map((w) => (
            <WorkoutCard key={w.id} workout={w} showDate={false} />
          ))}
        </>
      )}

      {settings ? (
        <Text style={styles.footer}>
          Macros du jour : {fmt(totals.protein_g)} g P · {fmt(totals.carbs_g)} g G · {fmt(totals.fats_g)} g L
        </Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  coach: { marginBottom: spacing.md },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '500', marginBottom: spacing.lg },
  kcalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  kcalBig: { color: colors.text, fontSize: 60, fontWeight: '700', letterSpacing: -1 },
  kcalLabel: { color: colors.textMuted, fontSize: 16 },
  kcalRight: { alignItems: 'flex-end' },
  kcalRemaining: { fontSize: 34, fontWeight: '700' },
  summary: { color: colors.textMuted, fontSize: 13 },
  footer: { color: colors.textDim, fontSize: 12, textAlign: 'center', marginTop: spacing.md },
});
