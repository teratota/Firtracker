import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import type { WorkoutSet, WorkoutWithSets } from '../types';
import { fmt, formatShortDate } from '../utils/format';
import { Badge, Card } from './ui';

export const CATEGORY_COLORS: Record<string, string> = {
  Musculation: colors.accent,
  Cardio: colors.success,
  Hybride: colors.fats,
};

export function formatSet(s: Pick<WorkoutSet, 'reps' | 'weight_kg' | 'distance_km' | 'duration_minutes'>): string {
  const parts: string[] = [];
  if (s.reps !== null) parts.push(`${s.reps} reps`);
  if (s.weight_kg !== null) parts.push(`${fmt(s.weight_kg)} kg`);
  if (s.distance_km !== null) parts.push(`${fmt(s.distance_km)} km`);
  if (s.duration_minutes !== null) parts.push(`${fmt(s.duration_minutes)} min`);
  return parts.length ? parts.join(' · ') : '—';
}

function groupByExercise(sets: WorkoutSet[]): { name: string; sets: WorkoutSet[] }[] {
  const groups: { name: string; sets: WorkoutSet[] }[] = [];
  for (const s of sets) {
    const last = groups[groups.length - 1];
    if (last && last.name === s.exercise_name) last.sets.push(s);
    else groups.push({ name: s.exercise_name, sets: [s] });
  }
  return groups;
}

interface Props {
  workout: WorkoutWithSets;
  showDate?: boolean;
  onLongPress?: () => void;
}

export default function WorkoutCard({ workout, showDate = true, onLongPress }: Props) {
  const groups = groupByExercise(workout.sets);
  const tonnage = workout.sets.reduce((acc, s) => acc + (s.reps ?? 0) * (s.weight_kg ?? 0), 0);
  const distance = workout.sets.reduce((acc, s) => acc + (s.distance_km ?? 0), 0);
  const minutes = workout.sets.reduce((acc, s) => acc + (s.duration_minutes ?? 0), 0);

  return (
    <Pressable onLongPress={onLongPress} delayLongPress={400}>
      <Card>
        <View style={styles.header}>
          <View style={styles.titleWrap}>
            <Text style={styles.title} numberOfLines={1}>
              {workout.title}
            </Text>
            {showDate ? <Text style={styles.date}>{formatShortDate(workout.date)}</Text> : null}
          </View>
          <Badge label={workout.category} color={CATEGORY_COLORS[workout.category] ?? colors.accent} />
        </View>

        {groups.map((g, i) => (
          <View key={`${g.name}-${i}`} style={styles.group}>
            <Text style={styles.exercise}>
              {g.name} <Text style={styles.count}>({g.sets.length} série{g.sets.length > 1 ? 's' : ''})</Text>
            </Text>
            {g.sets.map((s) => (
              <Text key={s.id} style={styles.setLine}>
                S{s.set_number} — {formatSet(s)}
              </Text>
            ))}
          </View>
        ))}

        {workout.notes ? <Text style={styles.notes}>📝 {workout.notes}</Text> : null}

        <View style={styles.footer}>
          {tonnage > 0 ? <Text style={styles.stat}>Volume : {fmt(tonnage)} kg</Text> : null}
          {distance > 0 ? <Text style={styles.stat}>Distance : {fmt(distance)} km</Text> : null}
          {minutes > 0 ? <Text style={styles.stat}>Durée : {fmt(minutes)} min</Text> : null}
          {workout.calories ? <Text style={styles.stat}>≈ {Math.round(workout.calories)} kcal</Text> : null}
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  titleWrap: { flex: 1, marginRight: spacing.sm },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  date: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  group: { marginTop: spacing.xs, marginBottom: spacing.xs },
  exercise: { color: colors.text, fontWeight: '600', fontSize: 14 },
  count: { color: colors.textDim, fontWeight: '400', fontSize: 12 },
  setLine: { color: colors.textMuted, fontSize: 13, marginLeft: spacing.sm, marginTop: 1 },
  notes: { color: colors.textMuted, fontSize: 13, marginTop: spacing.sm },
  footer: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm },
  stat: { color: colors.success, fontSize: 12, fontWeight: '600', marginRight: spacing.md },
});
