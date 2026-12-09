import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import {
  addNutritionLog,
  deleteNutritionLog,
  CustomFood,
  deleteCustomFood,
  deleteSavedDish,
  getCustomFoods,
  getNutritionLogs,
  getSavedDishes,
  SavedDish,
  deleteScannedProduct,
  getScannedProducts,
  ScannedRow,
} from '../db/database';
import BarcodeScanner from '../components/BarcodeScanner';
import { SCORE_COLORS } from '../nutrition/healthScore';
import LabelScanner from '../components/LabelScanner';
import DishComposer, { DishDraft } from '../components/DishComposer';
import { dishTotals } from '../nutrition/foods';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Chip, EmptyText, Field, LinkTiles, Screen, SectionTitle } from '../components/ui';
import MicrosCard from '../components/MicrosCard';
import VoiceMealSheet from '../components/VoiceMealSheet';
import { colors, radius, spacing } from '../theme';
import { MEAL_TYPES, MealType, NewNutritionLog, NutritionLog } from '../types';
import { useCompact } from '../hooks/useCompact';
import { fmt, parseDecimal, todayISO } from '../utils/format';

interface Favorite {
  emoji: string;
  food_name: string;
  meal_type: MealType;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
}

const FAVORITES: Favorite[] = [
  {
    emoji: '🥣',
    food_name: 'Skyr + Whey + Avoine',
    meal_type: 'Petit-déj',
    calories: 495,
    protein_g: 57,
    carbs_g: 48,
    fats_g: 6,
  },
  {
    emoji: '💊',
    food_name: 'Créatine Monohydrate 5g',
    meal_type: 'Collation',
    calories: 0,
    protein_g: 0,
    carbs_g: 0,
    fats_g: 0,
  },
  {
    emoji: '🥜',
    food_name: 'Noix de cajou 30g',
    meal_type: 'Collation',
    calories: 166,
    protein_g: 5.5,
    carbs_g: 9,
    fats_g: 13,
  },
  {
    emoji: '🍗',
    food_name: 'Poulet 180g + Riz basmati',
    meal_type: 'Déjeuner',
    calories: 557,
    protein_g: 61.5,
    carbs_g: 56,
    fats_g: 7,
  },
];

const MEAL_EMOJI: Record<string, string> = {
  'Petit-déj': '🌅',
  Déjeuner: '☀️',
  Dîner: '🌙',
  Collation: '🍎',
};

export default function NutritionScreen() {
  const navigation = useNavigation<any>();
  const compact = useCompact();
  const [logs, setLogs] = useState<NutritionLog[]>([]);
  const [mealType, setMealType] = useState<MealType>('Déjeuner');
  const [foodName, setFoodName] = useState('');
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fats, setFats] = useState('');
  const [busy, setBusy] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const [dishes, setDishes] = useState<SavedDish[]>([]);
  const [customFoods, setCustomFoods] = useState<CustomFood[]>([]);
  const [scanned, setScanned] = useState<ScannedRow[]>([]);
  const [barcode, setBarcode] = useState<{ code: string | null } | null>(null);
  const route = useRoute<any>();
  // Bouton rond de la barre d'onglets : ouvre directement le scanner.
  const scanRequest: number | undefined = route.params?.scan;
  useEffect(() => {
    if (scanRequest) setBarcode({ code: null });
  }, [scanRequest]);
  const [scanner, setScanner] = useState<{ food: CustomFood | null; start: 'camera' | null } | null>(null);
  const [composer, setComposer] = useState<{ draft: DishDraft | null; photo: 'camera' | 'library' | null } | null>(
    null
  );

  const load = useCallback(async () => {
    const [l, d, c, sc] = await Promise.all([
      getNutritionLogs(todayISO()),
      getSavedDishes(),
      getCustomFoods(),
      getScannedProducts(8),
    ]);
    setScanned(sc);
    setLogs(l);
    setDishes(d);
    setCustomFoods(c);
  }, []);

  const confirmDeleteFood = (f: CustomFood) => {
    Alert.alert('Supprimer l’aliment', `Supprimer « ${f.name} » de tes aliments ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          await deleteCustomFood(f.id);
          await load();
        },
      },
    ]);
  };

  const confirmDeleteDish = (d: SavedDish) => {
    Alert.alert('Supprimer le plat', `Supprimer « ${d.name} » de tes plats ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          await deleteSavedDish(d.id);
          await load();
        },
      },
    ]);
  };

  useFocusEffect(
    useCallback(() => {
      load().catch((e) => console.warn('Nutrition load error', e));
    }, [load])
  );

  const add = async (entry: NewNutritionLog) => {
    setBusy(true);
    try {
      await addNutritionLog(entry);
      setLastAdded(entry.food_name);
      await load();
    } catch (e) {
      Alert.alert('Erreur', `Impossible d'ajouter l'aliment.\n${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const addFavorite = (f: Favorite) =>
    add({
      date: todayISO(),
      meal_type: f.meal_type,
      food_name: f.food_name,
      calories: f.calories,
      protein_g: f.protein_g,
      carbs_g: f.carbs_g,
      fats_g: f.fats_g,
    });

  const addCustom = async () => {
    if (!foodName.trim()) {
      Alert.alert('Nom manquant', "Indique le nom de l'aliment.");
      return;
    }
    const values = [kcal, protein, carbs, fats].map((v) => parseDecimal(v) ?? 0);
    if (values.some((v) => v < 0)) {
      Alert.alert('Valeurs invalides', 'Les valeurs ne peuvent pas être négatives.');
      return;
    }
    await add({
      date: todayISO(),
      meal_type: mealType,
      food_name: foodName.trim(),
      calories: Math.round(values[0]),
      protein_g: values[1],
      carbs_g: values[2],
      fats_g: values[3],
    });
    setFoodName('');
    setKcal('');
    setProtein('');
    setCarbs('');
    setFats('');
  };

  const remove = async (id: number) => {
    try {
      await deleteNutritionLog(id);
      await load();
    } catch (e) {
      Alert.alert('Erreur', `Suppression impossible.\n${String(e)}`);
    }
  };

  const totals = logs.reduce(
    (acc, l) => ({
      calories: acc.calories + l.calories,
      protein_g: acc.protein_g + l.protein_g,
      carbs_g: acc.carbs_g + l.carbs_g,
      fats_g: acc.fats_g + l.fats_g,
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fats_g: 0 }
  );

  const sortedLogs = [...logs].sort(
    (a, b) => MEAL_TYPES.indexOf(a.meal_type as MealType) - MEAL_TYPES.indexOf(b.meal_type as MealType) || a.id - b.id
  );

  return (
    <Screen title="Nutrition" subtitle={lastAdded ? `✅ Ajouté : ${lastAdded}` : 'Journal alimentaire du jour'}>
      <LinkTiles
        items={[
          { emoji: '⏱️', title: 'Jeûne', sub: 'Minuteur 16:8 et autres', onPress: () => navigation.navigate('Fasting') },
          { emoji: '👨‍🍳', title: 'Recettes IA', sub: 'Selon tes calories ou ton frigo', onPress: () => navigation.navigate('Ai', { section: 'recettes' }) },
          { emoji: '💊', title: 'Compléments', sub: 'Prises du jour et rappels', onPress: () => navigation.navigate('Supplements') },
        ]}
      />

      <SectionTitle>Analyser un aliment</SectionTitle>
      <Pressable
        onPress={() => setBarcode({ code: null })}
        accessibilityLabel="Scanner un code-barres"
        style={({ pressed }) => [styles.barcodeBtn, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Ionicons name="barcode-outline" size={34} color={colors.onSuccess} />
        <View style={styles.flex}>
          <Text style={styles.barcodeTitle}>Scanner un code-barres</Text>
          <Text style={styles.barcodeSub}>Infos produit + note santé /100 · Open Food Facts</Text>
        </View>
        <Ionicons name="chevron-forward" size={22} color={colors.onSuccess} />
      </Pressable>
      <Pressable
        onPress={() => setVoiceOpen(true)}
        accessibilityLabel="Dire mon repas"
        style={({ pressed }) => [styles.voiceBtn, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Ionicons name="mic" size={22} color={colors.accent} />
        <Text style={styles.voiceText}>Dire mon repas</Text>
        <Text style={styles.voiceSub}>« 150 g de riz et une pomme »</Text>
      </Pressable>
      <View style={styles.analyzeRow}>
        <Pressable
          onPress={() => setComposer({ draft: null, photo: 'camera' })}
          style={({ pressed }) => [styles.analyzeBtn, styles.analyzeMain, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="camera" size={26} color={colors.onAccent} />
          <Text style={[styles.analyzeMainText, compact && styles.analyzeCompact]}>{compact ? 'Photo' : 'Photo du plat'}</Text>
          {compact ? null : <Text style={styles.analyzeSub}>reconnaissance</Text>}
        </Pressable>
        <Pressable
          onPress={() => setScanner({ food: null, start: null })}
          style={({ pressed }) => [styles.analyzeBtn, styles.analyzeMid, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="scan" size={24} color={colors.accent} />
          <Text style={[styles.analyzeText, compact && styles.analyzeCompact]}>Étiquette</Text>
          {compact ? null : <Text style={styles.analyzeSubDim}>tableau nutritionnel</Text>}
        </Pressable>
        <Pressable
          onPress={() => setComposer({ draft: null, photo: null })}
          style={({ pressed }) => [styles.analyzeBtn, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="search" size={24} color={colors.accent} />
          <Text style={[styles.analyzeText, compact && styles.analyzeCompact]}>{compact ? 'Aliments' : "Base d'aliments"}</Text>
          {compact ? null : <Text style={styles.analyzeSubDim}>3 484 Ciqual</Text>}
        </Pressable>
      </View>

      {scanned.length > 0 ? (
        <>
          <SectionTitle right={<Text style={styles.count}>Appui long = supprimer</Text>}>Produits scannés</SectionTitle>
          {scanned.map((sp) => {
            const lab = sp.score === null ? null : sp.score >= 75 ? 'Excellent' : sp.score >= 50 ? 'Bon' : sp.score >= 25 ? 'Médiocre' : 'Mauvais';
            const col = lab ? SCORE_COLORS[lab] : colors.textDim;
            return (
              <Pressable
                key={sp.barcode}
                onPress={() => setBarcode({ code: sp.barcode })}
                onLongPress={() =>
                  Alert.alert('Retirer de l’historique', `Retirer « ${sp.name} » ?`, [
                    { text: 'Annuler', style: 'cancel' },
                    {
                      text: 'Retirer',
                      style: 'destructive',
                      onPress: async () => {
                        await deleteScannedProduct(sp.barcode);
                        await load();
                      },
                    },
                  ])
                }
                delayLongPress={400}
                style={({ pressed }) => [styles.dishRow, { opacity: pressed ? 0.75 : 1 }]}
              >
                <View style={[styles.scoreDot, { backgroundColor: col }]} />
                <View style={styles.logInfo}>
                  <Text style={styles.logName} numberOfLines={1}>
                    {sp.name}
                  </Text>
                  <Text style={styles.logMacros} numberOfLines={1}>
                    {sp.brand ? `${sp.brand} · ` : ''}
                    {lab ? `${sp.score}/100 · ${lab}` : 'non noté'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textDim} />
              </Pressable>
            );
          })}
        </>
      ) : null}

      <BarcodeScanner
        visible={barcode !== null}
        initialCode={barcode?.code ?? null}
        onClose={() => setBarcode(null)}
        onChanged={() => {
          load().catch(() => undefined);
        }}
        onLabelFallback={() => {
          setBarcode(null);
          setTimeout(() => setScanner({ food: null, start: 'camera' }), 350);
        }}
      />

      {dishes.length > 0 ? (
        <>
          <SectionTitle right={<Text style={styles.count}>Appui long = supprimer</Text>}>Mes plats</SectionTitle>
          {dishes.map((d) => {
            const t = dishTotals(d.ingredients);
            return (
              <Pressable
                key={d.id}
                onPress={() => setComposer({ draft: { name: d.name, ingredients: d.ingredients }, photo: null })}
                onLongPress={() => confirmDeleteDish(d)}
                delayLongPress={400}
                style={({ pressed }) => [styles.dishRow, { opacity: pressed ? 0.75 : 1 }]}
              >
                <View style={styles.logInfo}>
                  <Text style={styles.logName} numberOfLines={1}>
                    🍽 {d.name}
                  </Text>
                  <Text style={styles.logMacros}>
                    {Math.round(t.weight)} g · {Math.round(t.totals.kcal ?? 0)} kcal · {fmt(t.totals.prot ?? 0)}P /{' '}
                    {fmt(t.totals.gluc ?? 0)}G / {fmt(t.totals.lip ?? 0)}L
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textDim} />
              </Pressable>
            );
          })}
        </>
      ) : null}

      {customFoods.length > 0 ? (
        <>
          <SectionTitle right={<Text style={styles.count}>Appui long = supprimer</Text>}>Mes aliments</SectionTitle>
          {customFoods.map((f) => (
            <Pressable
              key={f.id}
              onPress={() => setScanner({ food: f, start: null })}
              onLongPress={() => confirmDeleteFood(f)}
              delayLongPress={400}
              style={({ pressed }) => [styles.dishRow, { opacity: pressed ? 0.75 : 1 }]}
            >
              <View style={styles.logInfo}>
                <Text style={styles.logName} numberOfLines={1}>
                  🏷️ {f.name}
                </Text>
                <Text style={styles.logMacros}>
                  {Math.round(f.per100.kcal ?? 0)} kcal · {fmt(f.per100.prot ?? 0)}P / {fmt(f.per100.gluc ?? 0)}G /{' '}
                  {fmt(f.per100.lip ?? 0)}L pour 100 g{f.portion_g ? ` · portion ${f.portion_g} g` : ''}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textDim} />
            </Pressable>
          ))}
        </>
      ) : null}

      <LabelScanner
        visible={scanner !== null}
        initial={scanner?.food ?? null}
        startWith={scanner?.start ?? null}
        onClose={() => setScanner(null)}
        onChanged={() => {
          load().catch(() => undefined);
        }}
      />

      <DishComposer
        visible={composer !== null}
        initial={composer?.draft ?? null}
        startWithPhoto={composer?.photo ?? null}
        onClose={() => setComposer(null)}
        onChanged={() => {
          load().catch(() => undefined);
        }}
      />

      <SectionTitle>Ajout rapide</SectionTitle>
      <View style={styles.favGrid}>
        {FAVORITES.map((f) => (
          <Pressable
            key={f.food_name}
            disabled={busy}
            onPress={() => addFavorite(f)}
            style={({ pressed }) => [styles.fav, { opacity: pressed || busy ? 0.7 : 1 }]}
          >
            <Text style={styles.favEmoji}>{f.emoji}</Text>
            <Text style={styles.favName} numberOfLines={2}>
              {f.food_name}
            </Text>
            <Text style={styles.favMacros}>
              {f.calories} kcal · {fmt(f.protein_g)}P
            </Text>
          </Pressable>
        ))}
      </View>

      <SectionTitle>Ajout personnalisé</SectionTitle>
      <Card>
        <View style={styles.chips}>
          {MEAL_TYPES.map((m) => (
            <Chip key={m} label={`${MEAL_EMOJI[m]} ${m}`} selected={mealType === m} onPress={() => setMealType(m)} />
          ))}
        </View>
        <Field label="Aliment" placeholder="Ex. Omelette 3 œufs" value={foodName} onChangeText={setFoodName} />
        <View style={styles.row}>
          <Field
            label="kcal"
            containerStyle={styles.cell}
            keyboardType="decimal-pad"
            placeholder="0"
            value={kcal}
            onChangeText={setKcal}
          />
          <Field
            label="Prot. (g)"
            containerStyle={styles.cell}
            keyboardType="decimal-pad"
            placeholder="0"
            value={protein}
            onChangeText={setProtein}
          />
          <Field
            label="Gluc. (g)"
            containerStyle={styles.cell}
            keyboardType="decimal-pad"
            placeholder="0"
            value={carbs}
            onChangeText={setCarbs}
          />
          <Field
            label="Lip. (g)"
            containerStyle={[styles.cell, styles.cellLast]}
            keyboardType="decimal-pad"
            placeholder="0"
            value={fats}
            onChangeText={setFats}
          />
        </View>
        <Button label="Ajouter au journal" onPress={addCustom} loading={busy} />
      </Card>

      <SectionTitle right={<Text style={styles.count}>{logs.length} entrée{logs.length > 1 ? 's' : ''}</Text>}>
        Journal du jour
      </SectionTitle>
      <Card>
        <View style={styles.totals}>
          <Text style={[styles.total, { color: colors.calories }]}>{Math.round(totals.calories)} kcal</Text>
          <Text style={[styles.total, { color: colors.protein }]}>{fmt(totals.protein_g)} P</Text>
          <Text style={[styles.total, { color: colors.carbs }]}>{fmt(totals.carbs_g)} G</Text>
          <Text style={[styles.total, { color: colors.fats }]}>{fmt(totals.fats_g)} L</Text>
        </View>
        {sortedLogs.length === 0 ? (
          <EmptyText>Rien de noté aujourd'hui.</EmptyText>
        ) : (
          sortedLogs.map((l) => (
            <View key={l.id} style={styles.logRow}>
              <View style={styles.logInfo}>
                <Text style={styles.logName} numberOfLines={1}>
                  {MEAL_EMOJI[l.meal_type] ?? '🍽'} {l.food_name}
                </Text>
                <Text style={styles.logMacros}>
                  {l.meal_type} · {l.calories} kcal · {fmt(l.protein_g)}P / {fmt(l.carbs_g)}G / {fmt(l.fats_g)}L
                </Text>
              </View>
              <Pressable
                onPress={() => remove(l.id)}
                hitSlop={8}
                style={({ pressed }) => [styles.deleteBtn, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Text style={styles.deleteText}>✕</Text>
              </Pressable>
            </View>
          ))
        )}
      </Card>

      <MicrosCard refreshKey={logs.length} />
      <VoiceMealSheet visible={voiceOpen} defaultMeal={mealType} onClose={() => setVoiceOpen(false)} onChanged={() => load()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  voiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  voiceText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  voiceSub: { color: colors.textDim, fontSize: 12, flex: 1, textAlign: 'right' },
  flex: { flex: 1 },
  barcodeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.success,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  barcodeTitle: { color: colors.onSuccess, fontSize: 16, fontWeight: '800' },
  barcodeSub: { color: colors.onSuccess, fontSize: 12, opacity: 0.85, marginTop: 2 },
  scoreDot: { width: 14, height: 14, borderRadius: 7, marginRight: spacing.md },
  analyzeRow: { flexDirection: 'row', marginBottom: spacing.sm },
  analyzeBtn: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: spacing.md,
    alignItems: 'flex-start',
  },
  analyzeMain: { backgroundColor: colors.accent, borderColor: colors.accent, marginRight: spacing.sm },
  analyzeMid: { marginRight: spacing.sm },
  analyzeMainText: { color: colors.onAccent, fontWeight: '800', fontSize: 15, marginTop: 6 },
  analyzeSub: { color: colors.onAccent, fontSize: 11, opacity: 0.75 },
  analyzeCompact: { fontSize: 13 },
  analyzeText: { color: colors.text, fontWeight: '700', fontSize: 15, marginTop: 6 },
  analyzeSubDim: { color: colors.textMuted, fontSize: 11 },
  dishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  favGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  fav: {
    width: '48.5%',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  favEmoji: { fontSize: 22 },
  favName: { color: colors.text, fontWeight: '700', fontSize: 14, marginTop: 4, minHeight: 36 },
  favMacros: { color: colors.success, fontSize: 12, fontWeight: '600', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: spacing.xs },
  row: { flexDirection: 'row' },
  cell: { flex: 1, marginRight: 6 },
  cellLast: { marginRight: 0 },
  count: { color: colors.textMuted, fontSize: 13 },
  totals: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: spacing.sm,
    marginBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  total: { fontWeight: '800', fontSize: 14 },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  logInfo: { flex: 1, marginRight: spacing.sm },
  logName: { color: colors.text, fontSize: 15, fontWeight: '600' },
  logMacros: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { color: colors.danger, fontWeight: '800', fontSize: 14 },
});
