import React, { useCallback, useState } from 'react';
import MascotBubble from '../components/MascotBubble';
import { coachMessage } from '../mascots/reactions';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import SleepCard from '../components/SleepCard';
import WaterCard from '../components/WaterCard';
import SupplementsCard from '../components/SupplementsCard';
import { activeProfile, getProfiles, Profile } from '../profiles/profiles';
import { BodyCard, MotivationCard } from '../components/DashboardExtras';
import { WaterDay } from '../water/water';
import { celebrateNewBadges } from '../motivation/achievements';
import { pushWatchState } from '../wear/wearSync';
import { bedtimeFor, loadSleepOverview, SleepOverview, syncSleep } from '../sleep/sleep';
import {
  getHealthActivitiesByDate,
  getNutritionLogs,
  getNutritionTotals,
  getSettings,
  getSteps,
  getWorkoutsByDate,
} from '../db/database';
import { readStepsForDate } from '../health/steps';
import { syncActivities } from '../health/activities';
import HealthActivityCard from '../components/HealthActivityCard';
import { Card, EmptyText, ProgressBar, Screen, SectionTitle } from '../components/ui';
import WorkoutCard from '../components/WorkoutCard';
import StepsCard from '../components/StepsCard';
import { DEFAULT_TARGET_STEPS } from '../db/database';
import { colors, radius, spacing } from '../theme';
import { MEAL_TYPES } from '../types';
import type { HealthActivity, NutritionLog, NutritionTotals, UserSettings, WorkoutWithSets } from '../types';
import { useCompact } from '../hooks/useCompact';
import { fmt, formatLongDate, formatShortDate, todayISO } from '../utils/format';

const formatThousands = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Décale une date ISO (YYYY-MM-DD) de `delta` jours, en heure locale. */
function shiftISO(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  const pad = (v: number) => (v < 10 ? `0${v}` : String(v));
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

const EMPTY_TOTALS: NutritionTotals = { calories: 0, protein_g: 0, carbs_g: 0, fats_g: 0 };

export default function DashboardScreen() {
  const compact = useCompact();
  const [date, setDate] = useState(todayISO());
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [totals, setTotals] = useState<NutritionTotals>(EMPTY_TOTALS);
  const [workouts, setWorkouts] = useState<WorkoutWithSets[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [stepsRefresh, setStepsRefresh] = useState(0);
  const [activities, setActivities] = useState<HealthActivity[]>([]);

  const [logs, setLogs] = useState<NutritionLog[]>([]);
  const [pastSteps, setPastSteps] = useState<number | null>(null);
  const [sleep, setSleep] = useState<SleepOverview | null>(null);
  const [water, setWater] = useState<WaterDay | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  /** Profil actif, affiché seulement s'il y a plusieurs profils. */
  const [profile, setProfile] = useState<Profile | null>(null);
  const navigation = useNavigation<any>();
  const isToday = date === todayISO();

  const load = useCallback(async (day: string) => {
    const [s, t, w, l] = await Promise.all([
      getSettings(),
      getNutritionTotals(day),
      getWorkoutsByDate(day),
      getNutritionLogs(day),
    ]);
    setSettings(s);
    setTotals(t);
    setWorkouts(w);
    setLogs(l);
    setActivities(await getHealthActivitiesByDate(day));
    loadSleepOverview(todayISO(), 30)
      .then(setSleep)
      .catch(() => undefined);
    syncSleep(35)
      .then(async (r) => {
        if (r.status === 'ok') setSleep(await loadSleepOverview(todayISO(), 30));
      })
      .catch(() => undefined);
    if (day !== todayISO()) {
      // Jour passé : pas depuis Health Connect (plus précis), sinon ceux gardés en base.
      setPastSteps(await getSteps(day).catch(() => 0));
      readStepsForDate(day)
        .then((n) => n > 0 && setPastSteps(n))
        .catch(() => undefined);
    }
    // Synchro Health Connect en arrière-plan, puis rafraîchissement de la liste du jour.
    syncActivities(30)
      .then(async (r) => {
        if (r.status === 'ok') setActivities(await getHealthActivitiesByDate(day));
      })
      .catch(() => undefined);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load(date).catch((e) => console.warn('Dashboard load error', e));
      setFocusKey((k) => k + 1);
      pushWatchState();
      Promise.all([getProfiles(), activeProfile()])
        .then(([all, cur]) => setProfile(all.length > 1 ? cur : null))
        .catch(() => undefined);
    }, [load, date])
  );

  const goDay = (delta: number) => {
    const next = shiftISO(date, delta);
    if (next > todayISO()) return;
    setDate(next);
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setStepsRefresh((n) => n + 1);
    try {
      await load(date);
    } finally {
      setRefreshing(false);
    }
  }, [load, date]);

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
    sleepMin: sleep?.days[sleep.days.length - 1]?.night?.duration_min ?? null,
    sleepScore: sleep?.days[sleep.days.length - 1]?.score ?? null,
    sleepGoal: sleep?.prefs.goalMin,
    bedtimeMin: sleep ? bedtimeFor(sleep.prefs) : undefined,
    dinnerKcal: Math.round(logs.filter((l) => l.meal_type === 'Dîner').reduce((t, l) => t + l.calories, 0)),
    waterMl: water?.total,
    waterGoal: water?.goal,
  });

  const onWater = useCallback((d: WaterDay) => {
    setWater((prev) => {
      if (prev && prev.date === d.date && prev.total < prev.goal && d.total >= d.goal) celebrateNewBadges().catch(() => undefined);
      return d;
    });
  }, []);

  return (
    <Screen
      title={isToday ? "Aujourd'hui" : date === shiftISO(todayISO(), -1) ? 'Hier' : formatShortDate(date)}
      subtitle={formatLongDate(date)}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {profile ? (
        <View style={styles.profileRow}>
          <Pressable onPress={() => navigation.navigate('Profiles')} accessibilityLabel="Changer de profil" style={styles.profileChip}>
            <Text style={styles.profileText}>
              {profile.emoji} {profile.name} · changer
            </Text>
          </Pressable>
          <Pressable onPress={() => navigation.navigate('Challenge')} accessibilityLabel="Défi de la semaine" style={styles.profileChip}>
            <Text style={styles.profileText}>🏆 Défi</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.dayNav}>
        <Pressable onPress={() => goDay(-1)} accessibilityLabel="Jour précédent" style={styles.dayBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.dayLabel}>{formatLongDate(date)}</Text>
        <Pressable
          onPress={() => goDay(1)}
          disabled={isToday}
          accessibilityLabel="Jour suivant"
          style={[styles.dayBtn, isToday && { opacity: 0.3 }]}
        >
          <Ionicons name="chevron-forward" size={22} color={colors.text} />
        </Pressable>
      </View>
      {!isToday ? (
        <Pressable onPress={() => setDate(todayISO())} accessibilityLabel="Revenir à aujourd'hui" style={styles.backToday}>
          <Ionicons name="today-outline" size={16} color={colors.accent} />
          <Text style={styles.backTodayText}>Revenir à aujourd'hui</Text>
        </Pressable>
      ) : null}
      {isToday ? (
        <MascotBubble
          key={`${coach.mood}-${coach.text}`}
          mood={coach.mood}
          text={coach.text}
          size={compact ? 56 : 92}
          style={styles.coach}
        />
      ) : null}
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

      {isToday ? (
        <Pressable onPress={() => navigation.navigate('Recap')} accessibilityLabel="Bilan de la semaine" style={styles.reportBtn}>
          <Text style={styles.reportText}>
            📊 {[0, 1].includes(new Date().getDay()) ? 'Ton bilan de la semaine est prêt' : 'Ma semaine en un coup d’œil'}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.text} />
        </Pressable>
      ) : null}
      {isToday ? <MotivationCard onOpen={() => navigation.navigate('Motivation')} refreshKey={focusKey} /> : null}

      <SectionTitle>Hydratation</SectionTitle>
      <WaterCard key={date} date={date} onChange={onWater} />
      <SupplementsCard date={date} onOpen={() => navigation.navigate('Supplements')} refreshKey={focusKey} />

      <SectionTitle>Sommeil</SectionTitle>
      <SleepCard overview={sleep} date={date} onOpen={() => navigation.navigate('Sleep')} />

      <SectionTitle>Poids</SectionTitle>
      <BodyCard onOpen={() => navigation.navigate('Body')} refreshKey={focusKey} />

      <SectionTitle>Pas</SectionTitle>
      {isToday ? (
        <StepsCard
          target={settings?.target_steps ?? DEFAULT_TARGET_STEPS}
          refreshToken={stepsRefresh}
          weightKg={settings?.body_weight_kg}
        />
      ) : (
        <Card>
          <Text style={styles.pastSteps}>
            {pastSteps === null ? '…' : formatThousands(pastSteps)} <Text style={styles.kcalLabel}>pas</Text>
          </Text>
          <ProgressBar
            label="Objectif"
            current={pastSteps ?? 0}
            target={settings?.target_steps ?? DEFAULT_TARGET_STEPS}
            unit="pas"
            color={colors.success}
          />
        </Card>
      )}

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
        {isToday ? 'Entraînement du jour' : 'Entraînement'}
      </SectionTitle>
      {sessionsCount === 0 ? (
        <Card>
          <EmptyText>
            {isToday ? "Aucune séance enregistrée aujourd'hui. Direction l'onglet Séances 💪" : 'Aucune séance ce jour-là.'}
          </EmptyText>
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

      <SectionTitle>Repas</SectionTitle>
      {logs.length === 0 ? (
        <Card>
          <EmptyText>{isToday ? 'Rien de noté pour l’instant.' : 'Aucun repas noté ce jour-là.'}</EmptyText>
        </Card>
      ) : (
        <Card>
          {MEAL_TYPES.filter((m) => logs.some((l) => l.meal_type === m)).map((m) => {
            const items = logs.filter((l) => l.meal_type === m);
            const kcal = items.reduce((t, l) => t + l.calories, 0);
            return (
              <View key={m} style={styles.meal}>
                <View style={styles.mealHead}>
                  <Text style={styles.mealName}>{m}</Text>
                  <Text style={styles.mealKcal}>{Math.round(kcal)} kcal</Text>
                </View>
                {items.map((l) => (
                  <View key={l.id} style={styles.food}>
                    <Text style={styles.foodName} numberOfLines={1}>
                      {l.food_name}
                    </Text>
                    <Text style={styles.foodKcal}>{Math.round(l.calories)}</Text>
                  </View>
                ))}
              </View>
            );
          })}
        </Card>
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
  profileRow: { flexDirection: 'row', gap: 8 },
  profileChip: {
    alignSelf: 'flex-start',
    backgroundColor: colors.card,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: spacing.sm,
  },
  profileText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  coach: { marginBottom: spacing.md },
  dayNav: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    padding: 4,
    marginBottom: spacing.md,
  },
  dayBtn: { width: 44, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cardAlt },
  dayLabel: { flex: 1, textAlign: 'center', color: colors.text, fontWeight: '700', fontSize: 15 },
  backToday: { flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: 6, marginBottom: spacing.md },
  backTodayText: { color: colors.accent, fontWeight: '700' },
  pastSteps: { color: colors.text, fontSize: 44, fontWeight: '700', marginBottom: spacing.sm },
  meal: { marginBottom: spacing.md },
  mealHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  mealName: { color: colors.text, fontWeight: '800', fontSize: 15 },
  mealKcal: { color: colors.textMuted, fontWeight: '700' },
  food: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  foodName: { color: colors.textMuted, flex: 1, marginRight: spacing.sm },
  foodKcal: { color: colors.textMuted },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '500', marginBottom: spacing.lg },
  kcalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  kcalBig: { color: colors.text, fontSize: 60, fontWeight: '700', letterSpacing: -1 },
  kcalLabel: { color: colors.textMuted, fontSize: 16 },
  kcalRight: { alignItems: 'flex-end' },
  kcalRemaining: { fontSize: 34, fontWeight: '700' },
  summary: { color: colors.textMuted, fontSize: 13 },
  footer: { color: colors.textDim, fontSize: 12, textAlign: 'center', marginTop: spacing.md },
  reportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  reportText: { color: colors.text, fontWeight: '700' },
});
