import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import BodyMap from './BodyMap';
import { MUSCLE_LABELS, workoutMuscles } from '../data/muscles';
import { colors, radius, spacing } from '../theme';

/** « Muscles travaillés » d'une séance : carte du corps + liste triée par charge. */
export default function MusclesSummary({ names, title = 'Muscles travaillés' }: { names: string[]; title?: string }) {
  const { levels, ranking } = useMemo(() => workoutMuscles(names), [names]);
  if (!ranking.length) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <BodyMap levels={levels} width={280} />
      <View style={styles.list}>
        {ranking.map((r) => (
          <View key={r.muscle} style={styles.row}>
            <View style={[styles.bar, { opacity: 0.35 + 0.65 * (levels[r.muscle] ?? 0) }]} />
            <Text style={styles.name}>{MUSCLE_LABELS[r.muscle]}</Text>
            <Text style={styles.sets}>
              {r.sets ? `${r.sets} série${r.sets > 1 ? 's' : ''}` : 'en soutien'}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  title: { color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: spacing.sm },
  list: { marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  bar: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF5A36', marginRight: 8 },
  name: { color: colors.text, flex: 1, fontSize: 14 },
  sets: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
});
