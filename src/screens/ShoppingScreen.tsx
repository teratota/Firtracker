import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  addShoppingItem,
  clearShopping,
  deleteShoppingItem,
  getCustomFoods,
  getSavedDishes,
  getShoppingItems,
  SavedDish,
  setShoppingChecked,
  ShoppingItem,
  updateShoppingItem,
} from '../db/database';
import { getFood, normalize, searchFoods } from '../nutrition/foods';
import { AISLES, aisleFor, shortFoodName } from '../shopping/aisles';
import { Button, Card, EmptyText, Screen, SectionTitle } from '../components/ui';
import { colors, radius, spacing } from '../theme';

const AISLE_ICONS: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  'Fruits et légumes': 'leaf-outline',
  Boulangerie: 'cafe-outline',
  'Viandes et poissons': 'fish-outline',
  Crèmerie: 'egg-outline',
  Traiteur: 'restaurant-outline',
  'Épicerie salée': 'basket-outline',
  'Épicerie sucrée': 'ice-cream-outline',
  Surgelés: 'snow-outline',
  Boissons: 'wine-outline',
  'Hygiène et maison': 'sparkles-outline',
  Autres: 'pricetag-outline',
};

const aisleOrder = (a: string) => {
  const i = (AISLES as readonly string[]).indexOf(a);
  return i < 0 ? AISLES.length : i;
};

export default function ShoppingScreen({ header }: { header?: React.ReactNode }) {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const [customNames, setCustomNames] = useState<string[]>([]);
  const [dishes, setDishes] = useState<SavedDish[]>([]);
  const [dishPicker, setDishPicker] = useState(false);
  const [showChecked, setShowChecked] = useState(false);

  const load = useCallback(async () => {
    let [i, c, d] = await Promise.all([getShoppingItems(), getCustomFoods(), getSavedDishes()]);
    // Recalcule le rayon des articles (corrige ceux rangés avec une ancienne version du classement).
    const fixes = i.filter((it) => aisleFor(it.name) !== it.aisle);
    if (fixes.length) {
      await Promise.all(fixes.map((it) => updateShoppingItem(it.id, it.name, it.quantity, aisleFor(it.name))));
      i = await getShoppingItems();
    }
    setItems(i);
    setCustomNames(c.map((f) => f.name));
    setDishes(d);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch((e) => console.warn('Shopping load error', e));
    }, [load])
  );

  // Suggestions : mes aliments puis base Ciqual (noms courts, sans doublons).
  const suggestions = useMemo(() => {
    const q = normalize(name);
    if (q.length < 2) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    const push = (s: string) => {
      const k = normalize(s);
      if (!seen.has(k) && k !== q) {
        seen.add(k);
        out.push(s);
      }
    };
    customNames.filter((c) => normalize(c).includes(q)).forEach(push);
    searchFoods(name, 25).forEach((f) => push(shortFoodName(f.name)));
    return out.slice(0, 6);
  }, [name, customNames]);

  const add = async (n = name) => {
    const trimmed = n.trim();
    if (!trimmed) return;
    const clean = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    await addShoppingItem(clean, qty.trim() || null, aisleFor(clean));
    setName('');
    setQty('');
    await load();
  };

  const toggle = async (it: ShoppingItem) => {
    setItems((prev) => prev.map((p) => (p.id === it.id ? { ...p, checked: !p.checked } : p)));
    await setShoppingChecked(it.id, !it.checked);
  };

  const remove = (it: ShoppingItem) => {
    Alert.alert('Supprimer', `Retirer « ${it.name} » de la liste ?`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Retirer',
        style: 'destructive',
        onPress: async () => {
          await deleteShoppingItem(it.id);
          await load();
        },
      },
    ]);
  };

  const addDish = async (d: SavedDish) => {
    setDishPicker(false);
    for (const ing of d.ingredients) {
      const food = getFood(ing.code);
      if (!food) continue;
      const n = shortFoodName(food.name);
      await addShoppingItem(n, `${Math.round(ing.grams)} g`, aisleFor(food.name));
    }
    await load();
  };

  const todo = items.filter((i) => !i.checked);
  const done = items.filter((i) => i.checked);

  const groups = useMemo(() => {
    const map = new Map<string, ShoppingItem[]>();
    for (const it of todo) {
      const list = map.get(it.aisle) ?? [];
      list.push(it);
      map.set(it.aisle, list);
    }
    return [...map.entries()].sort((a, b) => aisleOrder(a[0]) - aisleOrder(b[0]));
  }, [todo]);

  const share = async () => {
    if (todo.length === 0) {
      Alert.alert('Liste vide', 'Ajoute des articles avant de partager.');
      return;
    }
    const lines = [`🛒 Liste de courses (${todo.length} article${todo.length > 1 ? 's' : ''})`];
    for (const [aisle, list] of groups) {
      lines.push('', aisle.toUpperCase());
      for (const it of list) lines.push(`☐ ${it.name}${it.quantity ? ` — ${it.quantity}` : ''}`);
    }
    lines.push('', 'Envoyée depuis FitTracker');
    try {
      await Share.share({ title: 'Liste de courses', message: lines.join('\n') });
    } catch (e) {
      Alert.alert('Partage impossible', String(e));
    }
  };

  const clear = () => {
    Alert.alert('Vider la liste', 'Que veux-tu supprimer ?', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Articles cochés',
        onPress: async () => {
          await clearShopping(true);
          await load();
        },
      },
      {
        text: 'Toute la liste',
        style: 'destructive',
        onPress: async () => {
          await clearShopping(false);
          await load();
        },
      },
    ]);
  };

  return (
    <Screen
      title="Courses"
      subtitle={todo.length ? `${todo.length} article${todo.length > 1 ? 's' : ''} à acheter` : 'Liste vide'}
      header={header}
    >
      {/* Ajout */}
      <Card>
        <View style={styles.addRow}>
          <TextInput
            style={[styles.input, styles.nameInput]}
            placeholder="Article"
            placeholderTextColor={colors.textDim}
            value={name}
            onChangeText={setName}
            onSubmitEditing={() => add()}
            returnKeyType="done"
          />
          <TextInput
            style={[styles.input, styles.qtyInput]}
            placeholder="Qté"
            placeholderTextColor={colors.textDim}
            value={qty}
            onChangeText={setQty}
            onSubmitEditing={() => add()}
          />
          <Pressable onPress={() => add()} style={({ pressed }) => [styles.addBtn, { opacity: pressed ? 0.7 : 1 }]}>
            <Ionicons name="add" size={26} color={colors.onAccent} />
          </Pressable>
        </View>
        {suggestions.length > 0 ? (
          <View style={styles.suggestions}>
            {suggestions.map((s) => (
              <Pressable key={s} onPress={() => add(s)} style={({ pressed }) => [styles.sugg, { opacity: pressed ? 0.7 : 1 }]}>
                <Text style={styles.suggText} numberOfLines={1}>
                  {s}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={styles.actions}>
          <Button
            label="🍽 Plat"
            small
            variant="secondary"
            onPress={() =>
              dishes.length
                ? setDishPicker(true)
                : Alert.alert('Aucun plat', 'Enregistre d’abord un plat dans Nutrition → Base d’aliments.')
            }
            style={styles.actionBtn}
          />
          <Button label="Partager" small onPress={share} style={styles.actionBtn} />
          <Pressable onPress={clear} hitSlop={8} style={styles.trash}>
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
          </Pressable>
        </View>
      </Card>

      {/* Articles par rayon */}
      {groups.length === 0 ? (
        <Card>
          <EmptyText>Rien à acheter pour l’instant. Ajoute un article ci-dessus.</EmptyText>
        </Card>
      ) : (
        groups.map(([aisle, list]) => (
          <View key={aisle}>
            <SectionTitle right={<Text style={styles.count}>{list.length}</Text>}>
              <Ionicons name={AISLE_ICONS[aisle] ?? 'pricetag-outline'} size={17} color={colors.accent} /> {aisle}
            </SectionTitle>
            <View style={styles.list}>
              {list.map((it, idx) => (
                <ItemRow key={it.id} item={it} last={idx === list.length - 1} onToggle={toggle} onLongPress={remove} />
              ))}
            </View>
          </View>
        ))
      )}

      {done.length > 0 ? (
        <>
          <SectionTitle
            right={
              <Button
                label={showChecked ? 'Masquer' : 'Afficher'}
                variant="ghost"
                small
                onPress={() => setShowChecked((s) => !s)}
              />
            }
          >
            Dans le panier ({done.length})
          </SectionTitle>
          {showChecked ? (
            <View style={styles.list}>
              {done.map((it, idx) => (
                <ItemRow key={it.id} item={it} last={idx === done.length - 1} onToggle={toggle} onLongPress={remove} />
              ))}
            </View>
          ) : null}
        </>
      ) : null}

      <Text style={styles.hint}>Touche un article pour le cocher · appui long pour le retirer</Text>

      <Modal visible={dishPicker} animationType="slide" transparent onRequestClose={() => setDishPicker(false)}>
        <View style={styles.backdrop}>
          <SafeAreaView edges={['bottom']} style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Ajouter les ingrédients d’un plat</Text>
              <Pressable onPress={() => setDishPicker(false)} hitSlop={12}>
                <Ionicons name="close" size={24} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView>
              {dishes.map((d) => (
                <Pressable
                  key={d.id}
                  onPress={() => addDish(d)}
                  style={({ pressed }) => [styles.dishRow, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <Text style={styles.dishName}>🍽 {d.name}</Text>
                  <Text style={styles.dishMeta} numberOfLines={2}>
                    {d.ingredients
                      .map((i) => getFood(i.code))
                      .filter(Boolean)
                      .map((f) => shortFoodName(f!.name))
                      .join(' · ')}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </Screen>
  );
}

function ItemRow({
  item,
  last,
  onToggle,
  onLongPress,
}: {
  item: ShoppingItem;
  last: boolean;
  onToggle: (i: ShoppingItem) => void;
  onLongPress: (i: ShoppingItem) => void;
}) {
  return (
    <Pressable
      onPress={() => onToggle(item)}
      onLongPress={() => onLongPress(item)}
      delayLongPress={400}
      style={({ pressed }) => [styles.item, !last && styles.itemBorder, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Ionicons
        name={item.checked ? 'checkmark-circle' : 'ellipse-outline'}
        size={24}
        color={item.checked ? colors.success : colors.textDim}
      />
      <Text style={[styles.itemName, item.checked && styles.itemDone]} numberOfLines={2}>
        {item.name}
      </Text>
      {item.quantity ? <Text style={[styles.itemQty, item.checked && styles.itemDone]}>{item.quantity}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  addRow: { flexDirection: 'row', alignItems: 'center' },
  input: {
    backgroundColor: colors.background,
    color: colors.text,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  nameInput: { flex: 1 },
  qtyInput: { width: 70, marginLeft: 6 },
  addBtn: {
    marginLeft: 6,
    width: 46,
    height: 46,
    borderRadius: radius.sm,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm },
  sugg: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 6,
    marginBottom: 6,
    maxWidth: '100%',
  },
  suggText: { color: colors.text, fontSize: 13 },
  actions: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md },
  actionBtn: { flex: 1, marginRight: spacing.sm },
  trash: {
    width: 40,
    height: 34,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { color: colors.textMuted, fontSize: 13 },
  list: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  itemBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  itemName: { flex: 1, color: colors.text, fontSize: 15, marginLeft: spacing.md },
  itemQty: { color: colors.textMuted, fontSize: 14, marginLeft: spacing.sm },
  itemDone: { color: colors.textDim, textDecorationLine: 'line-through' },
  hint: { color: colors.textDim, fontSize: 11, textAlign: 'center', marginTop: spacing.md },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: '70%',
    padding: spacing.lg,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '700', flex: 1 },
  dishRow: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  dishName: { color: colors.text, fontWeight: '700', fontSize: 15 },
  dishMeta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
});
