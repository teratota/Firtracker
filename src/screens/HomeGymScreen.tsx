import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Card, Screen, SectionTitle } from '../components/ui';
import { EXERCISES } from '../data/exercises';
import { canDo, GYM_ITEMS, GymItemDef, HomeGym, readHomeGym, saveHomeGym } from '../data/homeGym';
import { colors, radius, spacing } from '../theme';

const GROUPS: GymItemDef['group'][] = ['Poids libres', 'Bancs & supports', 'Accessoires', 'Cardio', 'Machines'];

/** Inventaire du matériel à la maison : coché = disponible, avec la charge max pour les poids. */
export default function HomeGymScreen() {
  const navigation = useNavigation<any>();
  const [gym, setGym] = useState<HomeGym>(readHomeGym);

  const update = (g: HomeGym) => {
    setGym(g);
    saveHomeGym(g);
  };

  const toggle = (id: GymItemDef['id']) => {
    const items = { ...gym.items };
    if (items[id]) delete items[id];
    else items[id] = {};
    update({ ...gym, items });
  };

  const setKg = (id: GymItemDef['id'], txt: string) => {
    const v = Number(txt.replace(',', '.'));
    update({ ...gym, items: { ...gym.items, [id]: { maxKg: txt.trim() && isFinite(v) && v > 0 ? v : null } } });
  };

  const possible = useMemo(() => EXERCISES.filter((e) => canDo(e.name, gym)), [gym]);
  const byGroup = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of possible) m.set(e.group, (m.get(e.group) ?? 0) + 1);
    return [...m.entries()];
  }, [possible]);
  const count = Object.keys(gym.items).length;

  return (
    <Screen title="Mon matériel" subtitle="Ce que tu as à la maison, pour des séances sur mesure">
      <Pressable onPress={() => navigation.navigate('Workouts')} style={styles.back} accessibilityLabel="Retour aux séances">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Séances</Text>
      </Pressable>

      <Card>
        <Text style={styles.big}>
          {possible.length} <Text style={styles.muted}>exercices possibles chez toi</Text>
        </Text>
        <Text style={styles.small}>
          {byGroup.map(([g, n]) => `${g} ${n}`).join(' · ')}
        </Text>
        <Text style={styles.small}>
          {count
            ? 'Le générateur (« 🏠 Mon matériel ») et le coach IA n’utiliseront que ce matériel, sans dépasser tes charges max.'
            : 'Coche ton matériel : le générateur et le coach IA s’en serviront pour tes séances à la maison.'}
        </Text>
      </Card>

      {GROUPS.map((group) => (
        <React.Fragment key={group}>
          <SectionTitle>{group}</SectionTitle>
          <Card>
            {GYM_ITEMS.filter((i) => i.group === group).map((it) => {
              const on = !!gym.items[it.id];
              return (
                <View key={it.id} style={styles.row}>
                  <Pressable
                    onPress={() => toggle(it.id)}
                    style={styles.item}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={it.label}
                  >
                    <Ionicons name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? colors.accent : colors.textDim} />
                    <Text style={styles.emoji}>{it.emoji}</Text>
                    <Text style={[styles.label, !on && styles.off]}>{it.label}</Text>
                  </Pressable>
                  {on && it.weighted ? (
                    <View style={styles.kgBox}>
                      <TextInput
                        defaultValue={gym.items[it.id]?.maxKg ? String(gym.items[it.id]!.maxKg).replace('.', ',') : ''}
                        onEndEditing={(e) => setKg(it.id, e.nativeEvent.text)}
                        placeholder="max"
                        placeholderTextColor={colors.textDim}
                        keyboardType="decimal-pad"
                        style={styles.kg}
                        accessibilityLabel={`${it.label} : charge max en kg`}
                      />
                      <Text style={styles.small}>kg</Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Card>
        </React.Fragment>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  big: { color: colors.text, fontSize: 28, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  small: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 46 },
  item: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  emoji: { fontSize: 20 },
  label: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  off: { color: colors.textMuted, fontWeight: '400' },
  kgBox: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kg: {
    width: 64,
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: radius.sm,
    paddingVertical: 6,
    paddingHorizontal: 8,
    textAlign: 'center',
    fontWeight: '700',
  },
});
