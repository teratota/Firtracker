import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { Storage } from 'expo-sqlite/kv-store';
import { Button, Card, Chip, EmptyText, Screen, SectionTitle } from '../components/ui';
import MascotView from '../components/MascotView';
import { aiRecipes, aiWeeklyReport, getReports, logRecipe, Recipe, remainingMacros, reportWeek, WeeklyReport } from '../ai/insights';
import { hasKey } from '../ai/llm';
import { currentMascot } from '../mascots';
import { cancelTag, ensureChannel, ensureNotifyPermission } from '../notify';
import * as Notifications from 'expo-notifications';
import { MEAL_TYPES, MealType } from '../types';
import { colors, radius, spacing } from '../theme';
import { formatShortDate } from '../utils/format';

const REMIND_KEY = 'fittracker.report.reminder';
const TAG = 'fittracker-bilan';

async function setReportReminder(on: boolean): Promise<boolean> {
  await cancelTag(TAG);
  await Storage.setItem(REMIND_KEY, on ? '1' : '0');
  if (!on) return true;
  if (!(await ensureNotifyPermission())) return false;
  await ensureChannel('bilan', 'Bilan de la semaine');
  await Notifications.scheduleNotificationAsync({
    content: { title: '📊 Ton bilan de la semaine', body: 'Ouvre FitTracker : ton coach fait le point et te propose 3 objectifs.', data: { tag: TAG } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 1, hour: 18, minute: 30, channelId: 'bilan' },
  });
  return true;
}

function ReportView({ r }: { r: WeeklyReport }) {
  return (
    <>
      <Text style={styles.rTitle}>{r.title}</Text>
      <Text style={styles.muted}>{r.summary}</Text>
      <View style={styles.scores}>
        {r.scores.map((s) => (
          <View key={s.area} style={styles.score}>
            <Text style={styles.scoreTop}>
              {s.emoji} {s.area} <Text style={{ color: s.score >= 7 ? colors.success : s.score >= 5 ? colors.accent : colors.warning }}>{s.score}/10</Text>
            </Text>
            <Text style={styles.small}>{s.comment}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.h}>👍 Points forts</Text>
      {r.wins.map((w) => (
        <Text key={w} style={styles.li}>
          • {w}
        </Text>
      ))}
      <Text style={styles.h}>🔧 À améliorer</Text>
      {r.improve.map((w) => (
        <Text key={w} style={styles.li}>
          • {w}
        </Text>
      ))}
      <Text style={styles.h}>🎯 Objectifs de la semaine</Text>
      {r.goals.map((g, i) => (
        <View key={g.goal} style={styles.goal}>
          <Text style={styles.goalNum}>{i + 1}</Text>
          <View style={styles.flex}>
            <Text style={styles.goalText}>{g.goal}</Text>
            <Text style={styles.small}>{g.why}</Text>
          </View>
        </View>
      ))}
    </>
  );
}

export default function AiInsightsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const [keyOk, setKeyOk] = useState<boolean | null>(null);
  const [reports, setReports] = useState<{ week: string; created_at: string; report: WeeklyReport }[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<'report' | 'recipes' | null>(null);
  const [remind, setRemind] = useState(false);
  const [mode, setMode] = useState<'macros' | 'frigo'>('macros');
  const [meal, setMeal] = useState<MealType>('Dîner');
  const [fridge, setFridge] = useState('');
  const [extra, setExtra] = useState('');
  const [rest, setRest] = useState<{ kcal: number; protein: number } | null>(null);
  const [recipes, setRecipes] = useState<{ intro: string; recipes: Recipe[] } | null>(null);
  const [openRecipe, setOpenRecipe] = useState<number | null>(0);
  const section: 'bilan' | 'recettes' = route.params?.section ?? 'bilan';

  useFocusEffect(
    useCallback(() => {
      hasKey().then(setKeyOk);
      getReports().then((r) => {
        setReports(r);
        setOpen((o) => o ?? r[0]?.week ?? null);
      });
      remainingMacros().then(setRest);
      Storage.getItem(REMIND_KEY).then((v) => setRemind(v === '1'));
    }, [])
  );

  const week = reportWeek();
  const hasThisWeek = reports.some((r) => r.week === week.monday);

  const genReport = async () => {
    setBusy('report');
    try {
      const r = await aiWeeklyReport();
      const all = await getReports();
      setReports(all);
      setOpen(r.week);
    } catch (e: any) {
      Alert.alert('Coach indisponible', e?.message ?? String(e));
    } finally {
      setBusy(null);
    }
  };

  const genRecipes = async () => {
    if (mode === 'frigo' && !fridge.trim()) return Alert.alert('Ton frigo', 'Liste quelques ingrédients que tu as sous la main.');
    setBusy('recipes');
    try {
      setRecipes(await aiRecipes({ mode, meal: meal.toLowerCase(), fridge, extra }));
      setOpenRecipe(0);
    } catch (e: any) {
      Alert.alert('Coach indisponible', e?.message ?? String(e));
    } finally {
      setBusy(null);
    }
  };

  const toggleRemind = async (v: boolean) => {
    setRemind(v);
    const ok = await setReportReminder(v);
    if (!ok) {
      setRemind(false);
      Alert.alert('Notifications', 'Autorise les notifications de FitTracker pour ce rappel.');
    }
  };

  const noKey = keyOk === false;

  const reportBlock = (
    <>
      <SectionTitle>Bilan de la semaine</SectionTitle>
      <Card>
        <Text style={styles.muted}>
          Semaine du {formatShortDate(week.monday)} au {formatShortDate(week.sunday)} : entraînement, alimentation, sommeil, poids… et 3 objectifs.
        </Text>
        <Button
          label={hasThisWeek ? '🔄 Refaire le bilan' : '📊 Faire mon bilan'}
          onPress={genReport}
          loading={busy === 'report'}
          disabled={noKey || busy !== null}
          style={styles.mt}
        />
        {busy === 'report' ? (
          <View style={styles.center}>
            <MascotView mascot={currentMascot()} color={colors.accent} size={90} />
            <Text style={styles.small}>Ton coach analyse ta semaine…</Text>
          </View>
        ) : null}
        <View style={[styles.row, styles.mt]}>
          <Text style={[styles.muted, styles.flex]}>Rappel le dimanche à 18 h 30</Text>
          <Switch value={remind} onValueChange={toggleRemind} trackColor={{ true: colors.accent, false: colors.cardAlt }} accessibilityLabel="Rappel du bilan" />
        </View>
      </Card>
      {reports.map((r) => (
        <Card key={r.week}>
          <Pressable onPress={() => setOpen((o) => (o === r.week ? null : r.week))} style={styles.row} accessibilityLabel={`Bilan du ${r.week}`}>
            <Text style={[styles.title, styles.flex]}>Semaine du {formatShortDate(r.week)}</Text>
            <Ionicons name={open === r.week ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
          </Pressable>
          {open === r.week ? <ReportView r={r.report} /> : <Text style={styles.small}>{r.report.title}</Text>}
        </Card>
      ))}
    </>
  );

  const recipeBlock = (
    <>
      <SectionTitle>Recettes du coach</SectionTitle>
      <Card>
        <View style={styles.chips}>
          <Chip label="🎯 Selon mes calories restantes" selected={mode === 'macros'} onPress={() => setMode('macros')} />
          <Chip label="🧊 Avec ce que j’ai" selected={mode === 'frigo'} onPress={() => setMode('frigo')} />
        </View>
        <View style={[styles.chips, styles.mt]}>
          {MEAL_TYPES.map((m) => (
            <Chip key={m} label={m} selected={meal === m} onPress={() => setMeal(m)} />
          ))}
        </View>
        {mode === 'macros' ? (
          <Text style={[styles.muted, styles.mt]}>
            Il te reste aujourd’hui : {rest ? `${rest.kcal} kcal · ${rest.protein} g de protéines` : '…'}
          </Text>
        ) : (
          <TextInput
            value={fridge}
            onChangeText={setFridge}
            placeholder="Ex. 3 œufs, épinards, feta, riz, poulet…"
            placeholderTextColor={colors.textDim}
            multiline
            style={[styles.input, styles.mt]}
          />
        )}
        <TextInput
          value={extra}
          onChangeText={setExtra}
          placeholder="Contraintes (végétarien, sans lactose, 15 min max…)"
          placeholderTextColor={colors.textDim}
          style={[styles.input, styles.mt]}
        />
        <Button label="👨‍🍳 Proposer des recettes" onPress={genRecipes} loading={busy === 'recipes'} disabled={noKey || busy !== null} style={styles.mt} />
      </Card>
      {recipes ? (
        <>
          <Text style={[styles.muted, styles.intro]}>{recipes.intro}</Text>
          {recipes.recipes.map((r, i) => (
            <Card key={r.name}>
              <Pressable onPress={() => setOpenRecipe((o) => (o === i ? null : i))} style={styles.row} accessibilityLabel={`Recette ${r.name}`}>
                <Text style={styles.recEmoji}>{r.emoji}</Text>
                <View style={styles.flex}>
                  <Text style={styles.title}>{r.name}</Text>
                  <Text style={styles.small}>
                    {r.minutes} min · {r.kcal} kcal · P {r.protein_g} g · G {r.carbs_g} g · L {r.fats_g} g (par portion)
                  </Text>
                </View>
                <Ionicons name={openRecipe === i ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
              </Pressable>
              {openRecipe === i ? (
                <>
                  <Text style={styles.h}>Ingrédients ({r.servings} portion{r.servings > 1 ? 's' : ''})</Text>
                  {r.ingredients.map((x) => (
                    <Text key={x} style={styles.li}>
                      • {x}
                    </Text>
                  ))}
                  <Text style={styles.h}>Préparation</Text>
                  {r.steps.map((x, k) => (
                    <Text key={k} style={styles.li}>
                      {k + 1}. {x}
                    </Text>
                  ))}
                  {r.tip ? <Text style={[styles.small, styles.mt]}>💡 {r.tip}</Text> : null}
                  <Button
                    label={`➕ Noter 1 portion au ${meal.toLowerCase()}`}
                    variant="secondary"
                    small
                    onPress={async () => {
                      await logRecipe(r, meal);
                      Alert.alert('Ajouté', `${r.name} noté dans ton journal (${r.kcal} kcal).`);
                      remainingMacros().then(setRest);
                    }}
                    style={styles.mt}
                  />
                </>
              ) : null}
            </Card>
          ))}
        </>
      ) : null}
    </>
  );

  return (
    <Screen title="Coach IA" subtitle="Bilans de la semaine et recettes">
      <Pressable onPress={() => navigation.goBack()} style={styles.back} accessibilityLabel="Retour">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Retour</Text>
      </Pressable>
      {noKey ? (
        <Card>
          <Text style={styles.title}>Clé du coach IA nécessaire</Text>
          <Text style={styles.muted}>Configure ta clé Gemini (gratuite) ou Claude dans Séances → Coach IA, puis reviens ici.</Text>
          <Button label="Ouvrir Séances" variant="secondary" onPress={() => navigation.navigate('Workouts')} style={styles.mt} />
        </Card>
      ) : null}
      {section === 'recettes' ? (
        <>
          {recipeBlock}
          {reportBlock}
        </>
      ) : (
        <>
          {reportBlock}
          {recipeBlock}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  center: { alignItems: 'center', marginTop: spacing.md },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  mt: { marginTop: spacing.sm },
  intro: { marginBottom: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: {
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  rTitle: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: spacing.sm, marginBottom: 4 },
  scores: { gap: 8, marginTop: spacing.md },
  score: { backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: 10 },
  scoreTop: { color: colors.text, fontWeight: '700' },
  h: { color: colors.text, fontWeight: '800', marginTop: spacing.md, marginBottom: 4 },
  li: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginTop: 2 },
  goal: { flexDirection: 'row', gap: 10, marginTop: 8 },
  goalNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accent,
    color: '#fff',
    textAlign: 'center',
    lineHeight: 26,
    fontWeight: '800',
    overflow: 'hidden',
  },
  goalText: { color: colors.text, fontWeight: '700' },
  recEmoji: { fontSize: 28 },
});
