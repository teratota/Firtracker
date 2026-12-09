import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getIntakes, getSupplements, setIntake, SLOTS, SlotId, Supplement } from '../supplements/supplements';
import { colors, radius, spacing } from '../theme';

interface Props {
  date: string;
  onOpen: () => void;
  refreshKey?: number;
}

/** Prises du jour, à cocher d'un tap. Masqué tant qu'aucun complément n'est ajouté. */
export default function SupplementsCard({ date, onOpen, refreshKey }: Props) {
  const [list, setList] = useState<Supplement[]>([]);
  const [taken, setTaken] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    const [l, t] = await Promise.all([getSupplements(), getIntakes(date)]);
    setList(l);
    setTaken(t);
  }, [date]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load, refreshKey]);

  if (!list.length) return null;
  const items = SLOTS.flatMap((slot) => list.filter((s) => s.slots.includes(slot.id)).map((s) => ({ s, slot })));
  const done = items.filter((x) => taken.has(`${x.s.id}:${x.slot.id}`)).length;

  const toggle = async (s: Supplement, slot: SlotId) => {
    const k = `${s.id}:${slot}`;
    const on = !taken.has(k);
    const next = new Set(taken);
    if (on) next.add(k);
    else next.delete(k);
    setTaken(next);
    await setIntake(s.id, date, slot, on);
  };

  return (
    <View style={styles.card}>
      <Pressable onPress={onOpen} style={styles.head} accessibilityLabel="Ouvrir les compléments">
        <Text style={styles.title}>
          💊 {done}/{items.length} prises
        </Text>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>
      <View style={styles.wrap}>
        {items.map(({ s, slot }) => {
          const on = taken.has(`${s.id}:${slot.id}`);
          return (
            <Pressable
              key={`${s.id}:${slot.id}`}
              onPress={() => toggle(s, slot.id).catch(() => undefined)}
              accessibilityLabel={`${s.name} ${slot.label}${on ? ', pris' : ''}`}
              style={[styles.pill, on && styles.pillOn]}
            >
              <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={on ? colors.success : colors.textMuted} />
              <Text style={[styles.pillText, on && styles.pillTextOn]}>
                {slot.emoji} {s.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.cardAlt,
  },
  pillOn: { backgroundColor: colors.successSoft },
  pillText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  pillTextOn: { color: colors.success },
});
