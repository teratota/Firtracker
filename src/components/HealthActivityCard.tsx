import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { activityInfo, activityTitle, sourceLabel } from '../health/activities';
import { colors, spacing } from '../theme';
import type { HealthActivity } from '../types';
import { fmt, formatShortDate } from '../utils/format';
import { Badge, Card } from './ui';
import { CATEGORY_COLORS } from './WorkoutCard';

const pad = (n: number) => (n < 10 ? `0${n}` : String(n));

function clock(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}h${pad(d.getMinutes())}`;
}

function duration(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${pad(m % 60)}`;
}

function pace(min: number, km: number): string | null {
  if (km < 0.2) return null;
  const secPerKm = Math.round((min * 60) / km);
  return `${Math.floor(secPerKm / 60)}'${pad(secPerKm % 60)}"/km`;
}

export default function HealthActivityCard({ activity, showDate = true }: { activity: HealthActivity; showDate?: boolean }) {
  const info = activityInfo(activity.exercise_type);
  const color = CATEGORY_COLORS[info.category] ?? colors.accent;
  const p = activity.distance_km ? pace(activity.duration_min, activity.distance_km) : null;

  return (
    <Card>
      <View style={styles.header}>
        <Text style={styles.emoji}>{info.emoji}</Text>
        <View style={styles.titleWrap}>
          <Text style={styles.title} numberOfLines={1}>
            {activityTitle(activity)}
          </Text>
          <Text style={styles.sub}>
            {showDate ? `${formatShortDate(activity.date)} · ` : ''}
            {clock(activity.start_time)} – {clock(activity.end_time)}
          </Text>
        </View>
        <Badge label={sourceLabel(activity.source)} color={color} />
      </View>

      <View style={styles.stats}>
        <Stat label="Durée" value={duration(activity.duration_min)} />
        {activity.distance_km ? <Stat label="Distance" value={`${fmt(activity.distance_km)} km`} /> : null}
        {activity.calories ? <Stat label="Calories" value={`${activity.calories} kcal`} /> : null}
        {activity.avg_hr ? (
          <Stat label="FC moy." value={`${activity.avg_hr} bpm`} sub={activity.max_hr ? `max ${activity.max_hr}` : undefined} />
        ) : null}
        {p && info.category === 'Cardio' ? <Stat label="Allure" value={p} /> : null}
      </View>
    </Card>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
      {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  emoji: { fontSize: 26, marginRight: spacing.sm },
  titleWrap: { flex: 1, marginRight: spacing.sm },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  sub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  stats: { flexDirection: 'row', flexWrap: 'wrap' },
  stat: { marginRight: spacing.lg, marginTop: spacing.xs },
  statLabel: { color: colors.textDim, fontSize: 11, fontWeight: '600' },
  statValue: { color: colors.text, fontSize: 15, fontWeight: '700' },
  statSub: { color: colors.textMuted, fontSize: 11 },
});
