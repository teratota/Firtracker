import React, { useEffect, useMemo, useState } from 'react';
import { microsOf } from '../nutrition/micros';
import { ActivityIndicator, Alert, Image, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { addNutritionLog, saveDish } from '../db/database';
import {
  CIQUAL_SOURCE,
  dishTotals,
  Food,
  formatNutrient,
  getFood,
  Ingredient,
  NUTRIENTS,
  nutrientsFor,
  searchFoods,
} from '../nutrition/foods';
import { analyzeDishPhoto, DishGuess, pickDishPhoto } from '../nutrition/foodVision';
import { colors, radius, spacing } from '../theme';
import { MEAL_TYPES, MealType } from '../types';
import { todayISO } from '../utils/format';
import { Button, Chip, Field } from './ui';

export interface DishDraft {
  name: string;
  ingredients: Ingredient[];
}

interface Props {
  visible: boolean;
  initial?: DishDraft | null;
  /** Lance directement l'analyse photo à l'ouverture. */
  startWithPhoto?: 'camera' | 'library' | null;
  defaultMeal?: MealType;
  onClose: () => void;
  /** Appelé après ajout au journal ou enregistrement d'un plat. */
  onChanged: () => void;
}

/** Portion par défaut : plats complets ≈ 250 g, ingrédients 100 g. */
const PLATE_GROUPS = ['plats composés', 'pizzas, tartes et crêpes salées', 'sandwichs', 'salades composées et crudités', 'soupes'];
const defaultGrams = (f: Food) => (PLATE_GROUPS.includes(f.group) ? 250 : 100);

export default function DishComposer({ visible, initial, startWithPhoto, defaultMeal = 'Déjeuner', onClose, onChanged }: Props) {
  const [name, setName] = useState('');
  const [items, setItems] = useState<Ingredient[]>([]);
  const [query, setQuery] = useState('');
  const [meal, setMeal] = useState<MealType>(defaultMeal);
  const [showMicro, setShowMicro] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [guesses, setGuesses] = useState<DishGuess[]>([]);
  const [suggestions, setSuggestions] = useState<Food[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(initial?.name ?? '');
    setItems(initial?.ingredients ?? []);
    setQuery('');
    setMeal(defaultMeal);
    setPhotoUri(null);
    setGuesses([]);
    setSuggestions([]);
    setShowMicro(false);
    if (startWithPhoto) runPhoto(startWithPhoto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const results = useMemo(() => (query.trim().length >= 2 ? searchFoods(query, 15) : []), [query]);
  const { totals, weight, incomplete } = useMemo(() => dishTotals(items), [items]);

  const runPhoto = async (source: 'camera' | 'library') => {
    try {
      const asset = await pickDishPhoto(source);
      if (!asset) return;
      setPhotoUri(asset.uri);
      setAnalyzing(true);
      const res = await analyzeDishPhoto(asset);
      setGuesses(res.guesses);
      setSuggestions(res.suggestions);
      if (!name.trim() && res.guesses[0]) setName(res.guesses[0].label);
    } catch (e) {
      Alert.alert('Analyse impossible', e instanceof Error ? e.message : String(e));
    } finally {
      setAnalyzing(false);
    }
  };

  const addFood = (f: Food) => {
    setItems((prev) => {
      const i = prev.findIndex((p) => p.code === f.code);
      if (i >= 0) return prev;
      return [...prev, { code: f.code, grams: defaultGrams(f) }];
    });
    setQuery('');
    Keyboard.dismiss();
  };

  const setGrams = (code: number, text: string) => {
    const g = Number(text.replace(',', '.'));
    setItems((prev) => prev.map((p) => (p.code === code ? { ...p, grams: Number.isFinite(g) ? g : 0 } : p)));
  };

  const removeItem = (code: number) => setItems((prev) => prev.filter((p) => p.code !== code));

  const dishName = () => name.trim() || (items.length === 1 ? getFood(items[0].code)?.name ?? 'Plat' : 'Plat composé');

  const addToJournal = async () => {
    if (items.length === 0 || weight <= 0) {
      Alert.alert('Plat vide', 'Ajoute au moins un aliment avec une quantité.');
      return;
    }
    setBusy(true);
    try {
      await addNutritionLog({
        date: todayISO(),
        meal_type: meal,
        food_name: `${dishName()} (${Math.round(weight)} g)`,
        calories: Math.round(totals.kcal ?? 0),
        protein_g: Math.round((totals.prot ?? 0) * 10) / 10,
        carbs_g: Math.round((totals.gluc ?? 0) * 10) / 10,
        fats_g: Math.round((totals.lip ?? 0) * 10) / 10,
        micros: microsOf(totals),
      });
      onChanged();
      onClose();
    } catch (e) {
      Alert.alert('Erreur', String(e));
    } finally {
      setBusy(false);
    }
  };

  const saveAsDish = async () => {
    if (items.length === 0) {
      Alert.alert('Plat vide', 'Ajoute au moins un aliment.');
      return;
    }
    try {
      await saveDish(dishName(), items.filter((i) => i.grams > 0));
      onChanged();
      Alert.alert('Plat enregistré ✅', `« ${dishName()} » est disponible dans tes plats.`);
    } catch (e) {
      Alert.alert('Erreur', String(e));
    }
  };

  const nutrientRows = NUTRIENTS.filter((n) => showMicro || ('main' in n && n.main));

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.header}>
          <Text style={styles.title}>Analyse du plat</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Photo */}
          <View style={styles.photoRow}>
            {photoUri ? <Image source={{ uri: photoUri }} style={styles.photo} /> : null}
            <View style={styles.photoBtns}>
              <Button label="📷 Prendre une photo" small onPress={() => runPhoto('camera')} disabled={analyzing} />
              <Button
                label="🖼️ Depuis la galerie"
                small
                variant="secondary"
                onPress={() => runPhoto('library')}
                disabled={analyzing}
                style={styles.mt6}
              />
            </View>
          </View>
          {analyzing ? (
            <View style={styles.analyzing}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.muted}>  Reconnaissance du plat…</Text>
            </View>
          ) : null}
          {guesses.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Plat reconnu</Text>
              <View style={styles.chips}>
                {guesses.map((g) => (
                  <Chip
                    key={g.label}
                    label={`${g.label} · ${Math.round(g.confidence * 100)} %`}
                    selected={name === g.label}
                    onPress={() => {
                      setName(g.label);
                      setQuery(g.keywords.slice(0, 2).join(' '));
                    }}
                  />
                ))}
              </View>
              {suggestions.length > 0 ? (
                <>
                  <Text style={styles.hint}>Aliments proches dans la base Ciqual — touche pour ajouter :</Text>
                  {suggestions.map((f) => (
                    <FoodRow key={f.code} food={f} onPress={() => addFood(f)} added={items.some((i) => i.code === f.code)} />
                  ))}
                </>
              ) : (
                <Text style={styles.hint}>Aucun aliment proche trouvé : cherche les ingrédients ci-dessous.</Text>
              )}
              <Text style={styles.disclaimer}>
                La reconnaissance est indicative : vérifie les aliments et ajuste les grammes.
              </Text>
            </View>
          ) : null}

          {/* Nom & recherche */}
          <Field label="Nom du plat" placeholder="Ex. Poulet riz brocolis" value={name} onChangeText={setName} />
          <Field
            label="Ajouter un aliment (base Ciqual, 3 484 aliments)"
            placeholder="Rechercher : riz cuit, poulet, huile d'olive…"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
          />
          {results.map((f) => (
            <FoodRow key={f.code} food={f} onPress={() => addFood(f)} added={items.some((i) => i.code === f.code)} />
          ))}
          {query.trim().length >= 2 && results.length === 0 ? <Text style={styles.hint}>Aucun aliment trouvé.</Text> : null}

          {/* Ingrédients */}
          <Text style={styles.section}>Composition</Text>
          {items.length === 0 ? (
            <Text style={styles.hint}>Ajoute des aliments par photo ou par recherche.</Text>
          ) : (
            items.map((it) => {
              const f = getFood(it.code);
              if (!f) return null;
              const n = nutrientsFor(f, it.grams || 0);
              return (
                <View key={it.code} style={styles.ingRow}>
                  <View style={styles.ingInfo}>
                    <Text style={styles.ingName} numberOfLines={2}>
                      {f.name}
                    </Text>
                    <Text style={styles.ingMacros}>
                      {formatNutrient(n.kcal, 0)} kcal · P {formatNutrient(n.prot, 1)} · G {formatNutrient(n.gluc, 1)} · L{' '}
                      {formatNutrient(n.lip, 1)}
                    </Text>
                  </View>
                  <TextInput
                    style={styles.grams}
                    keyboardType="decimal-pad"
                    value={it.grams ? String(it.grams) : ''}
                    onChangeText={(t) => setGrams(it.code, t)}
                    placeholder="0"
                    placeholderTextColor={colors.textDim}
                    selectTextOnFocus
                  />
                  <Text style={styles.unit}>g</Text>
                  <Pressable onPress={() => removeItem(it.code)} hitSlop={8} style={styles.remove}>
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </Pressable>
                </View>
              );
            })
          )}

          {/* Totaux */}
          {items.length > 0 ? (
            <View style={styles.card}>
              <View style={styles.totHeader}>
                <Text style={styles.cardTitle}>Valeurs nutritionnelles</Text>
                <Text style={styles.muted}>{Math.round(weight)} g</Text>
              </View>
              <View style={styles.bigRow}>
                <Text style={styles.bigKcal}>{formatNutrient(totals.kcal, 0)}</Text>
                <Text style={styles.bigUnit}> kcal</Text>
              </View>
              <View style={styles.tableHead}>
                <Text style={[styles.th, styles.thName]} />
                <Text style={styles.th}>Plat</Text>
                <Text style={styles.th}>/100 g</Text>
              </View>
              {nutrientRows.map((nut) => {
                const v = totals[nut.key];
                const per100 = weight > 0 && v !== null ? (v * 100) / weight : null;
                const isSub = 'sub' in nut && nut.sub;
                return (
                  <View key={nut.key} style={styles.tr}>
                    <Text style={[styles.td, styles.thName, isSub && styles.subName]}>
                      {nut.label}
                      {incomplete.has(nut.key) ? ' *' : ''}
                    </Text>
                    <Text style={styles.td}>
                      {formatNutrient(v, nut.dec)} {nut.unit}
                    </Text>
                    <Text style={[styles.td, styles.tdDim]}>{formatNutrient(per100, nut.dec)}</Text>
                  </View>
                );
              })}
              <Button
                label={showMicro ? 'Masquer minéraux & vitamines' : 'Voir minéraux & vitamines'}
                variant="ghost"
                small
                onPress={() => setShowMicro((s) => !s)}
              />
              {incomplete.size > 0 ? (
                <Text style={styles.disclaimer}>* Valeur manquante pour au moins un aliment : total sous-estimé.</Text>
              ) : null}
            </View>
          ) : null}

          {/* Actions */}
          <Text style={styles.section}>Repas</Text>
          <View style={styles.chips}>
            {MEAL_TYPES.map((m) => (
              <Chip key={m} label={m} selected={meal === m} onPress={() => setMeal(m)} />
            ))}
          </View>
          <Button label="Ajouter au journal du jour" variant="success" onPress={addToJournal} loading={busy} />
          <Button label="💾 Enregistrer comme plat" variant="secondary" onPress={saveAsDish} style={styles.mt8} />
          <Text style={styles.source}>{CIQUAL_SOURCE}</Text>
          <Text style={styles.source}>Reconnaissance : modèle Google AIY food V1 (Apache 2.0), exécuté sur le téléphone.</Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function FoodRow({ food, onPress, added }: { food: Food; onPress: () => void; added: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={added} style={({ pressed }) => [styles.foodRow, { opacity: added ? 0.5 : pressed ? 0.7 : 1 }]}>
      <View style={styles.ingInfo}>
        <Text style={styles.foodName} numberOfLines={2}>
          {food.name}
        </Text>
        <Text style={styles.foodMeta}>
          {food.group} · {formatNutrient(food.per100.kcal, 0)} kcal/100 g · P {formatNutrient(food.per100.prot, 1)} g
        </Text>
      </View>
      <Ionicons name={added ? 'checkmark-circle' : 'add-circle-outline'} size={22} color={added ? colors.success : colors.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: { color: colors.text, fontSize: 26, fontWeight: '800' },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl * 2 },
  photoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  photo: { width: 96, height: 96, borderRadius: radius.md, marginRight: spacing.md },
  photoBtns: { flex: 1 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: spacing.sm },
  analyzing: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  muted: { color: colors.textMuted, fontSize: 13 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardTitle: { color: colors.text, fontWeight: '700', fontSize: 16, marginBottom: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  hint: { color: colors.textMuted, fontSize: 12, marginVertical: spacing.xs },
  disclaimer: { color: colors.textDim, fontSize: 11, marginTop: spacing.sm, fontStyle: 'italic' },
  section: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: spacing.md, marginBottom: spacing.sm },
  foodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: 6,
  },
  foodName: { color: colors.text, fontSize: 14, fontWeight: '600' },
  foodMeta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  ingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: spacing.sm,
    marginBottom: 6,
  },
  ingInfo: { flex: 1, marginRight: spacing.sm },
  ingName: { color: colors.text, fontSize: 14, fontWeight: '600' },
  ingMacros: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  grams: {
    width: 64,
    backgroundColor: colors.background,
    color: colors.text,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingVertical: 6,
    paddingHorizontal: 8,
    textAlign: 'right',
    fontSize: 15,
  },
  unit: { color: colors.textMuted, marginLeft: 4, marginRight: 6 },
  remove: { padding: 4 },
  totHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bigRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: spacing.sm },
  bigKcal: { color: colors.success, fontSize: 34, fontWeight: '800' },
  bigUnit: { color: colors.textMuted, fontSize: 15, marginBottom: 6 },
  tableHead: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 4 },
  th: { flex: 1, color: colors.textDim, fontSize: 11, fontWeight: '700', textAlign: 'right' },
  thName: { flex: 1.6, textAlign: 'left' },
  tr: { flexDirection: 'row', paddingVertical: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  td: { flex: 1, color: colors.text, fontSize: 13, textAlign: 'right' },
  tdDim: { color: colors.textMuted },
  subName: { color: colors.textMuted, paddingLeft: spacing.md },
  source: { color: colors.textDim, fontSize: 10, textAlign: 'center', marginTop: spacing.md },
});
