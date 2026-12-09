import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Button, Card, Chip, EmptyText, Field, Screen, SectionTitle } from '../components/ui';
import LineChart from '../components/LineChart';
import {
  BodyMeasure,
  BodyProfile,
  calorieAdvice,
  composition,
  fatCategory,
  readBodyProfile,
  saveBodyProfile,
  deleteBodyMeasure,
  getBodyMeasures,
  goalEta,
  MEASURES,
  MeasureKey,
  readWeightGoal,
  saveBodyMeasure,
  saveWeightGoal,
  syncBodyFromHealth,
  WeightGoal,
  weeklyRate,
  weightTrend,
} from '../body/body';
import { addProgressPhoto, deleteProgressPhoto, getProgressPhotos, photoUri, Pose, POSES, ProgressPhoto } from '../body/photos';
import { getSettings, updateSettings } from '../db/database';
import { colors, radius, spacing } from '../theme';
import { formatShortDate, numToInput, parseDecimal, todayISO } from '../utils/format';
import type { UserSettings } from '../types';
import { celebrateNewBadges } from '../motivation/achievements';
import { AdaptivePrefs, AdaptiveState, applyCalorieTarget, computeAdaptive, readAdaptivePrefs, saveAdaptivePrefs } from '../nutrition/adaptiveAuto';

const RANGES = [
  { id: 30, label: '30 j' },
  { id: 90, label: '3 mois' },
  { id: 365, label: '1 an' },
] as const;

const fmtKg = (v: number) => `${v.toFixed(1).replace('.', ',')} kg`;
const signed = (v: number, unit: string) => `${v > 0 ? '+' : ''}${v.toFixed(1).replace('.', ',')} ${unit}`;

export default function BodyScreen() {
  const navigation = useNavigation<any>();
  const [measures, setMeasures] = useState<BodyMeasure[]>([]);
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [goal, setGoal] = useState<WeightGoal>({ target: null, rate: -0.5 });
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [range, setRange] = useState<30 | 90 | 365>(90);
  const [width, setWidth] = useState(320);
  const [weight, setWeight] = useState('');
  const [showMeasures, setShowMeasures] = useState(false);
  const [mvals, setMvals] = useState<Partial<Record<MeasureKey, string>>>({});
  const [goalInput, setGoalInput] = useState('');
  const [pose, setPose] = useState<Pose>('face');
  const [compare, setCompare] = useState<ProgressPhoto[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [profile, setProfile] = useState<BodyProfile>({ sex: null, heightCm: null });
  const [heightInput, setHeightInput] = useState('');
  const [adaptive, setAdaptive] = useState<AdaptiveState | null>(null);
  const [adaptivePrefs, setAdaptivePrefs] = useState<AdaptivePrefs | null>(null);

  const reload = useCallback(async () => {
    const [m, p, g, s, prof] = await Promise.all([getBodyMeasures(), getProgressPhotos(), readWeightGoal(), getSettings(), readBodyProfile()]);
    setProfile(prof);
    setHeightInput(prof.heightCm ? String(prof.heightCm) : '');
    setMeasures(m);
    setPhotos(p);
    setGoal(g);
    setGoalInput(g.target ? String(g.target).replace('.', ',') : '');
    setSettings(s);
    computeAdaptive().then(setAdaptive).catch(() => setAdaptive(null));
    readAdaptivePrefs().then(setAdaptivePrefs).catch(() => undefined);
    const today = m.find((x) => x.date === todayISO());
    setWeight(today?.weight_kg ? String(today.weight_kg).replace('.', ',') : '');
  }, []);

  const sync = useCallback(async () => {
    setSyncing(true);
    try {
      await syncBodyFromHealth();
      await reload();
    } finally {
      setSyncing(false);
    }
  }, [reload]);

  useFocusEffect(
    useCallback(() => {
      reload().catch(() => undefined);
      sync().catch(() => undefined);
    }, [reload, sync])
  );

  const trend = useMemo(() => weightTrend(measures), [measures]);
  const rate = useMemo(() => weeklyRate(trend), [trend]);
  const trendNow = trend.length ? trend[trend.length - 1].trend : null;
  const shown = trend.slice(-range);
  const advice = settings ? calorieAdvice(rate, goal, settings.target_calories, trendNow) : null;
  const eta = trendNow !== null && goal.target ? goalEta(trendNow, goal.target, rate) : null;
  const inner = Math.max(200, width - spacing.md * 2);
  const comp = useMemo(() => composition(measures, profile), [measures, profile]);
  const updateProfile = async (patch: Partial<BodyProfile>) => {
    const p = { ...profile, ...patch };
    setProfile(p);
    await saveBodyProfile(p);
  };

  const xLabels = useMemo(() => {
    const step = Math.max(1, Math.round(shown.length / 5));
    return shown
      .map((p, i) => ({ x: i, label: `${Number(p.date.slice(8))}/${Number(p.date.slice(5, 7))}` }))
      .filter((_, i) => i % step === 0);
  }, [shown]);

  const saveWeight = async () => {
    const w = parseDecimal(weight);
    const vals: Partial<BodyMeasure> = {};
    if (w !== null) {
      if (w < 25 || w > 350) return Alert.alert('Poids', 'Valeur de poids invalide.');
      vals.weight_kg = Math.round(w * 10) / 10;
    }
    for (const m of MEASURES) {
      const v = parseDecimal(mvals[m.key] ?? '');
      if (v !== null) vals[m.key] = v;
    }
    if (!Object.keys(vals).length) return Alert.alert('Mesures', 'Entre au moins ton poids ou une mensuration.');
    await saveBodyMeasure(todayISO(), vals);
    setMvals({});
    setShowMeasures(false);
    await reload();
    celebrateNewBadges().catch(() => undefined);
  };

  const saveGoal = async (patch: Partial<WeightGoal>) => {
    const g = { ...goal, ...patch };
    setGoal(g);
    await saveWeightGoal(g);
  };

  const applyAdvice = async () => {
    if (!settings || !advice) return;
    const ratio = advice.suggested / Math.max(settings.target_calories, 1);
    await updateSettings({
      ...settings,
      target_calories: advice.suggested,
      // Les glucides et lipides suivent, les protéines restent fixes.
      target_carbs: Math.round(settings.target_carbs * ratio),
      target_fats: Math.round(settings.target_fats * ratio),
    });
    Alert.alert('Objectif mis à jour', `Nouvel objectif : ${advice.suggested} kcal par jour.`);
    await reload();
  };

  const applyAdaptive = async () => {
    if (!settings || !adaptive?.advice) return;
    await applyCalorieTarget(settings, adaptive.advice.target);
    Alert.alert('Objectif mis à jour', `Nouvel objectif : ${adaptive.advice.target} kcal par jour.`);
    await reload();
  };

  const toggleAuto = async (auto: boolean) => {
    const p = { ...(adaptivePrefs ?? { auto: false, lastWeek: null, lastChange: null }), auto, lastWeek: null };
    setAdaptivePrefs(p);
    await saveAdaptivePrefs(p);
  };

  const addPhoto = async (source: 'camera' | 'galerie') => {
    try {
      const p = await addProgressPhoto(source, pose);
      if (p) {
        await reload();
        celebrateNewBadges().catch(() => undefined);
      }
    } catch (e: any) {
      Alert.alert('Photo', e?.message ?? "La photo n'a pas pu être ajoutée.");
    }
  };

  const togglePhoto = (p: ProgressPhoto) => {
    setCompare((cur) => (cur.some((c) => c.id === p.id) ? cur.filter((c) => c.id !== p.id) : [...cur.slice(-1), p]));
  };

  const removePhoto = (p: ProgressPhoto) =>
    Alert.alert('Supprimer la photo ?', formatShortDate(p.date), [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          await deleteProgressPhoto(p);
          setCompare((c) => c.filter((x) => x.id !== p.id));
          await reload();
        },
      },
    ]);

  // Mensurations : première et dernière valeur connues.
  const measureRows = MEASURES.map((m) => {
    const vals = measures.filter((x) => x[m.key] !== null && x[m.key] !== undefined);
    if (!vals.length) return null;
    const first = vals[0][m.key] as number;
    const last = vals[vals.length - 1][m.key] as number;
    return { ...m, first, last, since: vals[0].date, n: vals.length };
  }).filter(Boolean) as { key: MeasureKey; label: string; unit: string; first: number; last: number; since: string; n: number }[];

  const recent = [...measures].reverse().filter((m) => m.weight_kg).slice(0, 6);
  const pair = [...compare].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <Screen title="Poids & silhouette" subtitle="Tendance, mensurations et photos" refreshing={syncing} onRefresh={sync}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Pressable onPress={() => navigation.navigate('Dashboard')} style={styles.back} accessibilityLabel="Retour à l'accueil">
          <Ionicons name="chevron-back" size={18} color={colors.accent} />
          <Text style={styles.backText}>Accueil</Text>
        </Pressable>

        <Card>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={styles.muted}>Tendance lissée</Text>
              <Text style={styles.big}>{trendNow !== null ? fmtKg(trendNow) : '—'}</Text>
              <Text style={[styles.rate, { color: rate === null ? colors.textDim : rate < 0 ? colors.success : rate > 0 ? colors.warning : colors.text }]}>
                {rate === null ? 'Pèse-toi quelques jours pour voir ton rythme' : `${signed(rate, 'kg')} par semaine`}
              </Text>
            </View>
            <View style={styles.weightBox}>
              <Field
                value={weight}
                onChangeText={setWeight}
                placeholder="kg"
                keyboardType="decimal-pad"
                accessibilityLabel="Poids du jour"
                containerStyle={styles.weightField}
                style={styles.weightInput}
              />
            </View>
          </View>
          {showMeasures ? (
            <View style={styles.grid}>
              {MEASURES.map((m) => (
                <Field
                  key={m.key}
                  label={`${m.label} (${m.unit})`}
                  value={mvals[m.key] ?? ''}
                  onChangeText={(t) => setMvals((v) => ({ ...v, [m.key]: t }))}
                  keyboardType="decimal-pad"
                  containerStyle={styles.gridItem}
                />
              ))}
            </View>
          ) : null}
          <View style={styles.btnRow}>
            <Button label="Enregistrer" onPress={saveWeight} style={styles.flex} />
            <Button
              label={showMeasures ? 'Masquer' : '+ Mensurations'}
              variant="secondary"
              onPress={() => setShowMeasures((s) => !s)}
              style={styles.flex}
            />
          </View>
          <Text style={styles.small}>Les pesées d'une balance connectée à Samsung Health arrivent aussi toutes seules.</Text>
        </Card>

        <SectionTitle
          right={
            <View style={styles.chips}>
              {RANGES.map((r) => (
                <Chip key={r.id} label={r.label} selected={range === r.id} onPress={() => setRange(r.id)} />
              ))}
            </View>
          }
        >
          Courbe
        </SectionTitle>
        <Card>
          {shown.length ? (
            <>
              <LineChart
                width={inner - spacing.md * 2}
                xLabels={xLabels}
                reference={goal.target}
                series={[
                  { points: shown.map((p, i) => ({ x: i, y: p.weight })), color: colors.textMuted, dots: true, line: false },
                  { points: shown.map((p, i) => ({ x: i, y: p.trend })), color: colors.accent, width: 3 },
                ]}
              />
              <Text style={styles.small}>Points : pesées · ligne : tendance lissée · pointillés : objectif</Text>
            </>
          ) : (
            <EmptyText>Aucune pesée pour l'instant.</EmptyText>
          )}
        </Card>

        <SectionTitle>Composition corporelle</SectionTitle>
        <Card>
          <View style={styles.row}>
            <Chip label="Homme" selected={profile.sex === 'homme'} onPress={() => updateProfile({ sex: 'homme' })} />
            <Chip label="Femme" selected={profile.sex === 'femme'} onPress={() => updateProfile({ sex: 'femme' })} />
            <Field
              value={heightInput}
              onChangeText={setHeightInput}
              onEndEditing={() => updateProfile({ heightCm: parseDecimal(heightInput) })}
              placeholder="Taille (cm)"
              keyboardType="decimal-pad"
              accessibilityLabel="Taille en centimètres"
              containerStyle={styles.heightField}
            />
          </View>
          {comp.fat !== null ? (
            <View style={styles.compTop}>
              <View style={styles.flex}>
                <Text style={styles.muted}>Masse grasse estimée</Text>
                <Text style={styles.big}>{String(comp.fat).replace('.', ',')} %</Text>
                <Text style={styles.rate}>{fatCategory(comp.fat, profile.sex)}</Text>
              </View>
              <View style={styles.compKg}>
                {comp.fatKg !== null ? <Text style={styles.mVal}>🟡 {String(comp.fatKg).replace('.', ',')} kg de gras</Text> : null}
                {comp.leanKg !== null ? (
                  <Text style={styles.mVal}>
                    💪 {String(comp.leanKg).replace('.', ',')} kg de masse maigre{comp.leanSource === 'calcul' ? '*' : ''}
                  </Text>
                ) : null}
                {comp.waterKg ? <Text style={styles.small}>💧 Eau {String(comp.waterKg.v).replace('.', ',')} kg</Text> : null}
                {comp.bmr ? <Text style={styles.small}>🔥 Métabolisme de base {Math.round(comp.bmr.v)} kcal/j</Text> : null}
                {comp.ffmi ? <Text style={styles.small}>Indice de masse maigre (FFMI) {String(comp.ffmi).replace('.', ',')}</Text> : null}
              </View>
            </View>
          ) : null}
          <View style={styles.sources}>
            <Text style={styles.source}>
              ⌚ Montre :{' '}
              {comp.watchFat
                ? `${String(comp.watchFat.v).replace('.', ',')} % (${formatShortDate(comp.watchFat.date)})`
                : 'aucune mesure — Samsung Health → Composition corporelle, doigts sur les boutons de la montre'}
            </Text>
            <Text style={styles.source}>
              📏 Mètre ruban (US Navy) :{' '}
              {comp.navyFat
                ? `${String(comp.navyFat.v).replace('.', ',')} %`
                : !profile.sex || !profile.heightCm
                  ? 'indique ton sexe et ta taille'
                  : profile.sex === 'femme'
                    ? 'ajoute tours de taille, de cou et de hanches (« + Mensurations »)'
                    : 'ajoute tours de taille et de cou (« + Mensurations »)'}
            </Text>
          </View>
          {comp.history.length > 1 ? (
            <>
              <LineChart
                width={inner - spacing.md * 2}
                height={140}
                format={(v) => `${v.toFixed(0)} %`}
                xLabels={comp.history
                  .map((h, i) => ({ x: i, label: `${Number(h.date.slice(8))}/${Number(h.date.slice(5, 7))}` }))
                  .filter((_, i, a) => a.length <= 5 || i % Math.ceil(a.length / 5) === 0)}
                series={[
                  { points: comp.history.map((h, i) => ({ x: i, y: h.watch })), color: colors.accent, dots: true },
                  { points: comp.history.map((h, i) => ({ x: i, y: h.navy })), color: colors.warning, dots: true, dashed: true },
                ]}
              />
              <Text style={styles.small}>Ligne pleine : montre · pointillés : mètre ruban</Text>
            </>
          ) : null}
          <Text style={styles.small}>
            {comp.leanSource === 'calcul' ? '* masse maigre = poids − masse grasse (muscles, os, organes, eau). ' : ''}
            Mesure toujours dans les mêmes conditions (le matin à jeun, avant le sport) : c’est la tendance qui compte, pas le chiffre exact.
          </Text>
        </Card>

        <SectionTitle>Objectif</SectionTitle>
        <Card>
          <View style={styles.row}>
            <Field
              label="Poids visé (kg)"
              value={goalInput}
              onChangeText={setGoalInput}
              onEndEditing={() => saveGoal({ target: parseDecimal(goalInput) })}
              keyboardType="decimal-pad"
              containerStyle={styles.flex}
            />
          </View>
          <Text style={styles.muted}>Rythme visé</Text>
          <View style={[styles.chips, styles.mt]}>
            {[0.25, 0.5, 0.75, 1].map((r) => (
              <Chip key={r} label={`${String(r).replace('.', ',')} kg/sem`} selected={Math.abs(goal.rate) === r} onPress={() => saveGoal({ rate: -r })} />
            ))}
          </View>
          {eta ? <Text style={styles.eta}>🎯 Au rythme actuel : objectif atteint vers le {eta}</Text> : null}
          {adaptive?.advice && settings ? (
            <View style={styles.advice}>
              <Text style={styles.title}>🔥 Objectif adaptatif</Text>
              <Text style={styles.muted}>{adaptive.advice.text}</Text>
              {Math.abs(adaptive.advice.target - settings.target_calories) >= 50 ? (
                <Button label={`Passer à ${adaptive.advice.target} kcal`} small onPress={applyAdaptive} style={styles.mt} />
              ) : (
                <Text style={[styles.small, styles.mt]}>Ton objectif actuel ({settings.target_calories} kcal) est déjà le bon.</Text>
              )}
            </View>
          ) : null}
          <View style={[styles.autoRow, styles.mt]}>
            <View style={styles.flex}>
              <Text style={styles.title}>Réajuster tout seul chaque semaine</Text>
              <Text style={styles.small}>
                {adaptivePrefs?.lastChange
                  ? `Dernier réajustement le ${formatShortDate(adaptivePrefs.lastChange.date)} : ${adaptivePrefs.lastChange.from} → ${adaptivePrefs.lastChange.to} kcal.`
                  : "Le lundi, l'objectif suit ta dépense réelle (±250 kcal au plus par semaine)."}
              </Text>
            </View>
            <Switch
              value={!!adaptivePrefs?.auto}
              onValueChange={(v) => toggleAuto(v).catch(() => undefined)}
              trackColor={{ true: colors.accent, false: colors.border }}
            />
          </View>
          {adaptive?.advice ? null : advice ? (
            <View style={styles.advice}>
              <Text style={styles.title}>🍽️ Ajustement des calories</Text>
              <Text style={styles.muted}>{advice.text}</Text>
              {advice.suggested !== advice.current ? (
                <Button label={`Passer à ${advice.suggested} kcal`} small onPress={applyAdvice} style={styles.mt} />
              ) : null}
            </View>
          ) : (
            <Text style={styles.small}>
              Après ~2 semaines de pesées et de repas saisis, l'appli calcule ta dépense réelle et propose l'objectif calorique qui colle à ton rythme.
            </Text>
          )}
        </Card>

        <SectionTitle>Mensurations</SectionTitle>
        <Card>
          {measureRows.length ? (
            measureRows.map((m) => (
              <View key={m.key} style={styles.mRow}>
                <Text style={[styles.muted, styles.flex]}>{m.label}</Text>
                <Text style={styles.mVal}>
                  {String(m.last).replace('.', ',')} {m.unit}
                </Text>
                <Text style={[styles.mDelta, { color: m.last - m.first <= 0 ? colors.success : colors.warning }]}>
                  {m.n > 1 ? signed(m.last - m.first, m.unit) : ''}
                </Text>
              </View>
            ))
          ) : (
            <EmptyText>Ajoute tes mensurations avec « + Mensurations » : l'évolution s'affichera ici.</EmptyText>
          )}
        </Card>

        <SectionTitle>Photos de progression</SectionTitle>
        <Card>
          <View style={styles.chips}>
            {POSES.map((p) => (
              <Chip key={p.id} label={p.label} selected={pose === p.id} onPress={() => setPose(p.id)} />
            ))}
          </View>
          <View style={[styles.btnRow, styles.mt]}>
            <Button label="📷 Prendre" onPress={() => addPhoto('camera')} style={styles.flex} />
            <Button label="🖼️ Galerie" variant="secondary" onPress={() => addPhoto('galerie')} style={styles.flex} />
          </View>
          {pair.length === 2 ? (
            <View style={styles.compare}>
              {pair.map((p, i) => (
                <View key={p.id} style={styles.flex}>
                  <Image source={{ uri: photoUri(p) }} style={styles.compareImg} />
                  <Text style={styles.compareLabel}>
                    {i === 0 ? 'Avant' : 'Après'} · {formatShortDate(p.date)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {photos.length ? (
            <>
              <Text style={styles.small}>Touche 2 photos pour les comparer avant / après · appui long pour supprimer</Text>
              <View style={styles.photoGrid}>
                {photos.map((p) => {
                  const on = compare.some((c) => c.id === p.id);
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => togglePhoto(p)}
                      onLongPress={() => removePhoto(p)}
                      style={[styles.thumbBox, on && styles.thumbOn]}
                      accessibilityLabel={`Photo du ${p.date}`}
                    >
                      <Image source={{ uri: photoUri(p) }} style={styles.thumb} />
                      <Text style={styles.thumbLabel}>{formatShortDate(p.date)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : (
            <EmptyText>Une photo par mois dans la même pose et la même lumière : c'est le meilleur juge des progrès.</EmptyText>
          )}
        </Card>

        {recent.length ? (
          <>
            <SectionTitle>Dernières pesées</SectionTitle>
            <Card>
              {recent.map((m) => (
                <Pressable
                  key={m.date}
                  onLongPress={() =>
                    Alert.alert('Supprimer cette mesure ?', formatShortDate(m.date), [
                      { text: 'Annuler', style: 'cancel' },
                      { text: 'Supprimer', style: 'destructive', onPress: () => deleteBodyMeasure(m.date).then(reload) },
                    ])
                  }
                  style={styles.mRow}
                >
                  <Text style={[styles.muted, styles.flex]}>{formatShortDate(m.date)}</Text>
                  <Text style={styles.mVal}>{fmtKg(m.weight_kg!)}</Text>
                  <Text style={styles.small}>{m.source === 'manuel' ? '✍️' : '⌚'}</Text>
                </Pressable>
              ))}
            </Card>
          </>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 14 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 6 },
  big: { color: colors.text, fontSize: 32, fontWeight: '800' },
  rate: { fontSize: 13, fontWeight: '600' },
  mt: { marginTop: spacing.sm },
  weightBox: { width: 110 },
  weightField: { marginBottom: 0 },
  weightInput: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.sm },
  gridItem: { width: '48%' },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  eta: { color: colors.text, marginTop: spacing.md },
  advice: { backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md, gap: 4 },
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  mVal: { color: colors.text, fontWeight: '700' },
  mDelta: { width: 72, textAlign: 'right', fontWeight: '600', fontSize: 13 },
  compare: { flexDirection: 'row', gap: 8, marginTop: spacing.md },
  compareImg: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.md, backgroundColor: colors.cardAlt },
  compareLabel: { color: colors.text, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: spacing.sm },
  thumbBox: { width: '31%', borderRadius: radius.sm, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  thumbOn: { borderColor: colors.accent },
  thumb: { width: '100%', aspectRatio: 3 / 4, backgroundColor: colors.cardAlt },
  thumbLabel: { color: colors.textMuted, fontSize: 11, textAlign: 'center', paddingVertical: 2 },
  heightField: { flex: 1, marginBottom: 0 },
  compTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md },
  compKg: { flex: 1.3, gap: 3 },
  sources: { backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: 10, gap: 4, marginTop: spacing.md },
  source: { color: colors.textMuted, fontSize: 12 },
});
