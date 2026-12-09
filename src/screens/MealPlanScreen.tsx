import React, { useCallback, useMemo, useState } from 'react';
import { microsOf } from '../nutrition/micros';
import { Alert, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  addNutritionLog,
  addPlannedMeal,
  addShoppingItem,
  copyMealPlan,
  CustomFood,
  deletePlannedMeal,
  getCustomFoods,
  getMealPlan,
  getSavedDishes,
  PlannedMeal,
  SavedDish,
  updatePlannedServings,
} from '../db/database';
import { dishTotals, getFood } from '../nutrition/foods';
import { aisleFor, shortFoodName } from '../shopping/aisles';
import { Button, Chip, Screen } from '../components/ui';
import { colors, radius, spacing } from '../theme';
import { MEAL_TYPES, MealType } from '../types';
import { todayISO } from '../utils/format';

const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MEAL_ICONS: Record<string, string> = { 'Petit-déj': '🌅', Déjeuner: '☀️', Dîner: '🌙', Collation: '🍎' };

const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.split('-').map((v) => parseInt(v, 10));
  return new Date(y, m - 1, d);
};
/** Lundi de la semaine contenant `d`. */
const mondayOf = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayLabel = (d: Date) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
const fmtServ = (s: number) => (Number.isInteger(s) ? String(s) : s.toFixed(1).replace('.', ','));

interface Nutri {
  kcal: number;
  prot: number;
  gluc: number;
  lip: number;
}

export default function MealPlanScreen({ header }: { header?: React.ReactNode }) {
  const [monday, setMonday] = useState(() => mondayOf(new Date()));
  const [plan, setPlan] = useState<PlannedMeal[]>([]);
  const [dishes, setDishes] = useState<SavedDish[]>([]);
  const [foods, setFoods] = useState<CustomFood[]>([]);
  const [adding, setAdding] = useState<{ date: string; meal: MealType } | null>(null);
  const [editing, setEditing] = useState<PlannedMeal | null>(null);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday]);
  const from = iso(days[0]);
  const to = iso(days[6]);

  const load = useCallback(async () => {
    const [p, d, f] = await Promise.all([getMealPlan(from, to), getSavedDishes(), getCustomFoods()]);
    setPlan(p);
    setDishes(d);
    setFoods(f);
  }, [from, to]);

  useFocusEffect(
    useCallback(() => {
      load().catch((e) => console.warn('Meal plan load error', e));
    }, [load])
  );

  /** Valeurs nutritionnelles d'une entrée (plat × portions, ou aliment × grammes). */
  const nutriOf = (m: PlannedMeal): Nutri | null => {
    if (m.dish_id) {
      const d = dishes.find((x) => x.id === m.dish_id);
      if (!d) return null;
      const t = dishTotals(d.ingredients).totals;
      return {
        kcal: (t.kcal ?? 0) * m.servings,
        prot: (t.prot ?? 0) * m.servings,
        gluc: (t.gluc ?? 0) * m.servings,
        lip: (t.lip ?? 0) * m.servings,
      };
    }
    if (m.food_id) {
      const f = foods.find((x) => x.id === m.food_id);
      if (!f) return null;
      const k = m.servings; // grammes / 100
      return { kcal: (f.per100.kcal ?? 0) * k, prot: (f.per100.prot ?? 0) * k, gluc: (f.per100.gluc ?? 0) * k, lip: (f.per100.lip ?? 0) * k };
    }
    return null;
  };

  /** Micronutriments d'un repas planifié (plat composé ou aliment). */
  const microsOfPlanned = (m: PlannedMeal) => {
    if (m.dish_id) {
      const d = dishes.find((x) => x.id === m.dish_id);
      return d ? microsOf(dishTotals(d.ingredients).totals, m.servings) : undefined;
    }
    const f = m.food_id ? foods.find((x) => x.id === m.food_id) : null;
    return f ? microsOf(f.per100 as Record<string, number | null>, m.servings) : undefined;
  };

  const qtyText = (m: PlannedMeal) =>
    m.dish_id ? `${fmtServ(m.servings)} portion${m.servings > 1 ? 's' : ''}` : m.food_id ? `${Math.round(m.servings * 100)} g` : '';

  const dayTotal = (date: string) =>
    plan
      .filter((m) => m.date === date)
      .reduce(
        (acc, m) => {
          const n = nutriOf(m);
          return n ? { kcal: acc.kcal + n.kcal, prot: acc.prot + n.prot, known: acc.known } : { ...acc, known: false };
        },
        { kcal: 0, prot: 0, known: true }
      );

  /* ------------------------------ Actions ------------------------------ */

  const addEntry = async (entry: Omit<PlannedMeal, 'id' | 'date' | 'meal_type'>) => {
    if (!adding) return;
    await addPlannedMeal({ ...entry, date: adding.date, meal_type: adding.meal });
    setAdding(null);
    await load();
  };

  const shareWeek = async () => {
    if (plan.length === 0) {
      Alert.alert('Planning vide', 'Ajoute des repas avant de partager.');
      return;
    }
    const lines = [`📅 Menu de la semaine du ${days[0].getDate()} ${MONTHS[days[0].getMonth()]} au ${days[6].getDate()} ${MONTHS[days[6].getMonth()]}`];
    for (const d of days) {
      const date = iso(d);
      const meals = plan.filter((m) => m.date === date);
      if (meals.length === 0) continue;
      lines.push('', `▶ ${dayLabel(d).toUpperCase()}`);
      for (const mt of MEAL_TYPES) {
        const items = meals.filter((m) => m.meal_type === mt);
        if (items.length === 0) continue;
        const txt = items
          .map((m) => {
            const q = qtyText(m);
            return q && !(m.dish_id && m.servings === 1) ? `${m.label} (${q})` : m.label;
          })
          .join(', ');
        lines.push(`${MEAL_ICONS[mt] ?? '•'} ${mt} : ${txt}`);
      }
      const t = dayTotal(date);
      if (t.kcal > 0) lines.push(`   ≈ ${Math.round(t.kcal)} kcal · ${Math.round(t.prot)} g protéines${t.known ? '' : ' (hors repas libres)'}`);
    }
    lines.push('', 'Planifié avec FitTracker');
    try {
      await Share.share({ title: 'Menu de la semaine', message: lines.join('\n') });
    } catch (e) {
      Alert.alert('Partage impossible', String(e));
    }
  };

  const toShopping = async () => {
    // Somme des ingrédients de tous les plats de la semaine (grammes × portions).
    const grams = new Map<number, number>();
    const free: string[] = [];
    for (const m of plan) {
      if (m.dish_id) {
        const d = dishes.find((x) => x.id === m.dish_id);
        for (const ing of d?.ingredients ?? []) grams.set(ing.code, (grams.get(ing.code) ?? 0) + ing.grams * m.servings);
      } else if (m.food_id) {
        free.push(`${m.label}|${Math.round(m.servings * 100)} g`);
      } else {
        free.push(`${m.label}|`);
      }
    }
    if (grams.size === 0 && free.length === 0) {
      Alert.alert('Rien à ajouter', 'Planifie des plats pour générer la liste de courses.');
      return;
    }
    const byName = new Map<string, { g: number; aisleName: string }>();
    for (const [code, g] of grams) {
      const f = getFood(code);
      if (!f) continue;
      const n = shortFoodName(f.name);
      const prev = byName.get(n);
      byName.set(n, { g: (prev?.g ?? 0) + g, aisleName: f.name });
    }
    for (const [n, v] of byName) {
      const q = v.g >= 1000 ? `${(Math.round(v.g / 100) / 10).toString().replace('.', ',')} kg` : `${Math.round(v.g)} g`;
      await addShoppingItem(n, q, aisleFor(v.aisleName));
    }
    for (const f of free) {
      const [label, q] = f.split('|');
      await addShoppingItem(label, q || null, aisleFor(label));
    }
    Alert.alert('Liste de courses', `${byName.size + free.length} article(s) ajouté(s) à tes courses.`);
  };

  const copyPrevious = () => {
    const prevFrom = iso(addDays(monday, -7));
    const prevTo = iso(addDays(monday, -1));
    Alert.alert('Copier la semaine précédente', 'Les repas de la semaine dernière seront ajoutés à cette semaine.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Copier',
        onPress: async () => {
          const n = await copyMealPlan(prevFrom, prevTo, 7);
          await load();
          if (n === 0) Alert.alert('Rien à copier', 'La semaine précédente est vide.');
        },
      },
    ]);
  };

  const logToJournal = async (m: PlannedMeal) => {
    const n = nutriOf(m);
    await addNutritionLog({
      date: todayISO(),
      meal_type: m.meal_type,
      food_name: m.label + (qtyText(m) ? ` (${qtyText(m)})` : ''),
      calories: Math.round(n?.kcal ?? 0),
      protein_g: Math.round((n?.prot ?? 0) * 10) / 10,
      carbs_g: Math.round((n?.gluc ?? 0) * 10) / 10,
      fats_g: Math.round((n?.lip ?? 0) * 10) / 10,
      micros: microsOfPlanned(m),
    });
    setEditing(null);
    Alert.alert('Ajouté au journal ✅', `${m.label} dans le ${m.meal_type.toLowerCase()} d’aujourd’hui.`);
  };

  const weekTitle = `${days[0].getDate()} ${MONTHS[days[0].getMonth()]} – ${days[6].getDate()} ${MONTHS[days[6].getMonth()]}`;
  const isCurrentWeek = iso(mondayOf(new Date())) === from;

  return (
    <Screen title="Repas" subtitle={`${plan.length} repas planifié${plan.length > 1 ? 's' : ''} cette semaine`} header={header}>
      {/* Navigation semaine */}
      <View style={styles.weekNav}>
        <Pressable onPress={() => setMonday((m) => addDays(m, -7))} hitSlop={10} style={styles.navBtn}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => setMonday(mondayOf(new Date()))}>
          <Text style={styles.weekTitle}>{weekTitle}</Text>
          <Text style={styles.weekSub}>{isCurrentWeek ? 'Cette semaine' : 'Revenir à cette semaine'}</Text>
        </Pressable>
        <Pressable onPress={() => setMonday((m) => addDays(m, 7))} hitSlop={10} style={styles.navBtn}>
          <Ionicons name="chevron-forward" size={22} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.actions}>
        <Button label="📤 Partager la semaine" onPress={shareWeek} style={styles.flex} />
      </View>
      <View style={styles.actions}>
        <Button label="🛒 Vers les courses" small variant="secondary" onPress={toShopping} style={[styles.flex, styles.mr]} />
        <Button label="⧉ Copier sem. préc." small variant="secondary" onPress={copyPrevious} style={styles.flex} />
      </View>

      {/* Jours */}
      {days.map((d) => {
        const date = iso(d);
        const meals = plan.filter((m) => m.date === date);
        const t = dayTotal(date);
        const today = date === todayISO();
        return (
          <View key={date} style={[styles.day, today && styles.dayToday]}>
            <View style={styles.dayHeader}>
              <Text style={[styles.dayTitle, today && { color: colors.accent }]}>
                {dayLabel(d)}
                {today ? ' · aujourd’hui' : ''}
              </Text>
              {t.kcal > 0 ? (
                <Text style={styles.dayKcal}>
                  ≈ {Math.round(t.kcal)} kcal · {Math.round(t.prot)} g P
                </Text>
              ) : null}
            </View>
            {MEAL_TYPES.map((mt) => {
              const items = meals.filter((m) => m.meal_type === mt);
              return (
                <View key={mt} style={styles.slot}>
                  <Text style={styles.slotLabel}>
                    {MEAL_ICONS[mt]} {mt}
                  </Text>
                  <View style={styles.slotItems}>
                    {items.map((m) => (
                      <Pressable
                        key={m.id}
                        onPress={() => setEditing(m)}
                        style={({ pressed }) => [styles.entry, { opacity: pressed ? 0.7 : 1 }]}
                      >
                        <Text style={styles.entryText} numberOfLines={1}>
                          {m.label}
                        </Text>
                        {qtyText(m) && !(m.dish_id && m.servings === 1) ? <Text style={styles.entryQty}>{qtyText(m)}</Text> : null}
                      </Pressable>
                    ))}
                    <Pressable onPress={() => setAdding({ date, meal: mt })} hitSlop={6} style={styles.addSlot}>
                      <Ionicons name="add" size={16} color={colors.accent} />
                      {items.length === 0 ? <Text style={styles.addSlotText}>Ajouter</Text> : null}
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        );
      })}

      <AddMealSheet
        target={adding}
        dishes={dishes}
        foods={foods}
        onClose={() => setAdding(null)}
        onAdd={addEntry}
      />

      <EditMealSheet
        meal={editing}
        onClose={() => setEditing(null)}
        onLog={logToJournal}
        onServings={async (m, s) => {
          await updatePlannedServings(m.id, s);
          setEditing(null);
          await load();
        }}
        onDelete={async (m) => {
          await deletePlannedMeal(m.id);
          setEditing(null);
          await load();
        }}
      />
    </Screen>
  );
}

/* --------------------------- Ajout d'un repas --------------------------- */

function AddMealSheet({
  target,
  dishes,
  foods,
  onClose,
  onAdd,
}: {
  target: { date: string; meal: MealType } | null;
  dishes: SavedDish[];
  foods: CustomFood[];
  onClose: () => void;
  onAdd: (e: Omit<PlannedMeal, 'id' | 'date' | 'meal_type'>) => void;
}) {
  const [free, setFree] = useState('');
  const [servings, setServings] = useState(1);
  const d = target ? parse(target.date) : null;
  return (
    <Modal visible={target !== null} transparent animationType="slide" onRequestClose={onClose} onShow={() => { setFree(''); setServings(1); }}>
      <View style={styles.backdrop}>
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {target ? `${MEAL_ICONS[target.meal]} ${target.meal} · ${d ? dayLabel(d) : ''}` : ''}
            </Text>
            <Pressable onPress={onClose} hitSlop={12}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.freeRow}>
            <TextInput
              style={styles.freeInput}
              placeholder="Repas libre (ex. Resto, Pâtes bolo…)"
              placeholderTextColor={colors.textDim}
              value={free}
              onChangeText={setFree}
              onSubmitEditing={() => free.trim() && onAdd({ dish_id: null, food_id: null, label: free.trim(), servings: 1 })}
            />
            <Pressable
              onPress={() => free.trim() && onAdd({ dish_id: null, food_id: null, label: free.trim(), servings: 1 })}
              style={styles.freeBtn}
            >
              <Ionicons name="add" size={24} color={colors.onAccent} />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled">
            {dishes.length > 0 ? (
              <>
                <View style={styles.servRow}>
                  <Text style={styles.sheetSection}>Mes plats</Text>
                  <View style={styles.servChips}>
                    {[0.5, 1, 2, 4].map((s) => (
                      <Chip key={s} label={`×${fmtServ(s)}`} selected={servings === s} onPress={() => setServings(s)} />
                    ))}
                  </View>
                </View>
                {dishes.map((dish) => {
                  const t = dishTotals(dish.ingredients);
                  return (
                    <Pressable
                      key={dish.id}
                      onPress={() => onAdd({ dish_id: dish.id, food_id: null, label: dish.name, servings })}
                      style={({ pressed }) => [styles.pickRow, { opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Text style={styles.pickName}>🍽 {dish.name}</Text>
                      <Text style={styles.pickMeta}>
                        {Math.round((t.totals.kcal ?? 0) * servings)} kcal · {Math.round((t.totals.prot ?? 0) * servings)} g P
                        {servings !== 1 ? ` (×${fmtServ(servings)})` : ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </>
            ) : (
              <Text style={styles.hint}>Astuce : enregistre tes plats (Nutrition → Base d’aliments) pour les planifier avec leurs calories.</Text>
            )}
            {foods.length > 0 ? (
              <>
                <Text style={styles.sheetSection}>Mes aliments (portion)</Text>
                {foods.map((f) => {
                  const g = f.portion_g ?? 100;
                  return (
                    <Pressable
                      key={f.id}
                      onPress={() => onAdd({ dish_id: null, food_id: f.id, label: f.name, servings: g / 100 })}
                      style={({ pressed }) => [styles.pickRow, { opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Text style={styles.pickName}>🏷️ {f.name}</Text>
                      <Text style={styles.pickMeta}>
                        {g} g · {Math.round(((f.per100.kcal ?? 0) * g) / 100)} kcal
                      </Text>
                    </Pressable>
                  );
                })}
              </>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

/* --------------------------- Repas planifié --------------------------- */

function EditMealSheet({
  meal,
  onClose,
  onLog,
  onServings,
  onDelete,
}: {
  meal: PlannedMeal | null;
  onClose: () => void;
  onLog: (m: PlannedMeal) => void;
  onServings: (m: PlannedMeal, s: number) => void;
  onDelete: (m: PlannedMeal) => void;
}) {
  return (
    <Modal visible={meal !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdropCenter} onPress={onClose}>
        <Pressable style={styles.dialog} onPress={() => undefined}>
          {meal ? (
            <>
              <Text style={styles.sheetTitle}>{meal.label}</Text>
              <Text style={styles.pickMeta}>
                {meal.meal_type} · {dayLabel(parse(meal.date))}
              </Text>
              {meal.dish_id ? (
                <>
                  <Text style={styles.sheetSection}>Portions</Text>
                  <View style={styles.servChips}>
                    {[0.5, 1, 1.5, 2, 3, 4].map((s) => (
                      <Chip key={s} label={`×${fmtServ(s)}`} selected={meal.servings === s} onPress={() => onServings(meal, s)} />
                    ))}
                  </View>
                </>
              ) : null}
              <Button label="✅ Ajouter au journal d’aujourd’hui" variant="success" onPress={() => onLog(meal)} style={styles.mt} />
              <Button label="Retirer du planning" variant="danger" onPress={() => onDelete(meal)} style={styles.mt} />
            </>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  mr: { marginRight: spacing.sm },
  mt: { marginTop: spacing.sm },
  weekNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  navBtn: { padding: spacing.sm },
  weekTitle: { color: colors.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  weekSub: { color: colors.textMuted, fontSize: 12, textAlign: 'center' },
  actions: { flexDirection: 'row', marginBottom: spacing.sm },
  day: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  dayToday: { borderColor: colors.accent },
  dayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  dayTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  dayKcal: { color: colors.success, fontSize: 12, fontWeight: '600' },
  slot: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 5 },
  slotLabel: { color: colors.textMuted, fontSize: 13, width: 104, paddingTop: 5 },
  slotItems: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardAlt,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginRight: 6,
    marginBottom: 4,
    maxWidth: '100%',
  },
  entryText: { color: colors.text, fontSize: 13, flexShrink: 1 },
  entryQty: { color: colors.textMuted, fontSize: 11, marginLeft: 6 },
  addSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    borderStyle: 'dashed',
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 4,
  },
  addSlotText: { color: colors.accent, fontSize: 12, marginLeft: 2 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  backdropCenter: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: spacing.lg },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: '80%',
    padding: spacing.lg,
  },
  dialog: { backgroundColor: colors.background, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '700', flex: 1 },
  sheetSection: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: spacing.md, marginBottom: spacing.sm },
  freeRow: { flexDirection: 'row', alignItems: 'center' },
  freeInput: {
    flex: 1,
    backgroundColor: colors.card,
    color: colors.text,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  freeBtn: {
    marginLeft: 6,
    width: 46,
    height: 46,
    borderRadius: radius.sm,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  servRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  servChips: { flexDirection: 'row', flexWrap: 'wrap' },
  pickRow: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  pickName: { color: colors.text, fontSize: 15, fontWeight: '600' },
  pickMeta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  hint: { color: colors.textMuted, fontSize: 12, marginTop: spacing.md },
});
