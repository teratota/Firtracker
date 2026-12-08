import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ChallengeRow } from '../screens/MotivationScreen';
import { Challenge, checkBadges, getUnlockedBadges, loadMotivationStats, weeklyChallenges, BADGES } from '../motivation/motivation';
import { getBodyMeasures, weeklyRate, weightTrend } from '../body/body';
import { colors, radius, spacing } from '../theme';
import { refreshWidget } from '../widget/widgetTask';

/** Tuile Motivation de l'accueil : série en cours + défis de la semaine. */
export function MotivationCard({ onOpen, refreshKey }: { onOpen: () => void; refreshKey: number }) {
  const [streak, setStreak] = useState<{ cur: number; today: boolean } | null>(null);
  const [list, setList] = useState<Challenge[]>([]);
  const [badges, setBadges] = useState(0);
  useEffect(() => {
    (async () => {
      const s = await loadMotivationStats();
      setStreak({ cur: s.currentStreak, today: s.activeToday });
      refreshWidget(s.currentStreak).catch(() => undefined);
      setList((await weeklyChallenges()).list);
      await checkBadges(s);
      setBadges((await getUnlockedBadges()).size);
    })().catch(() => undefined);
  }, [refreshKey]);
  return (
    <Pressable onPress={onOpen} accessibilityLabel="Ouvrir la motivation" style={({ pressed }) => [styles.card, { opacity: pressed ? 0.85 : 1 }]}>
      <View style={styles.row}>
        <Text style={styles.fire}>🔥</Text>
        <View style={styles.flex}>
          <Text style={styles.title}>
            {streak?.cur ?? 0} jour{(streak?.cur ?? 0) > 1 ? 's' : ''} d’affilée
          </Text>
          <Text style={styles.muted}>{streak?.today ? 'Journée validée ✅' : 'Bouge aujourd’hui pour garder la série'}</Text>
        </View>
        <View style={styles.badgePill}>
          <Text style={styles.badgeText}>
            🎖️ {badges}/{BADGES.length}
          </Text>
        </View>
      </View>
      {list.map((c) => (
        <ChallengeRow key={c.id} c={c} />
      ))}
    </Pressable>
  );
}

/** Tuile Poids de l'accueil : tendance lissée et rythme. */
export function BodyCard({ onOpen, refreshKey }: { onOpen: () => void; refreshKey: number }) {
  const [info, setInfo] = useState<{ trend: number | null; rate: number | null; last: string | null }>({ trend: null, rate: null, last: null });
  useEffect(() => {
    getBodyMeasures()
      .then((m) => {
        const t = weightTrend(m);
        const w = m.filter((x) => x.weight_kg);
        setInfo({ trend: t.length ? t[t.length - 1].trend : null, rate: weeklyRate(t), last: w.length ? w[w.length - 1].date : null });
      })
      .catch(() => undefined);
  }, [refreshKey]);
  return (
    <Pressable onPress={onOpen} accessibilityLabel="Ouvrir poids et silhouette" style={({ pressed }) => [styles.card, styles.row, { opacity: pressed ? 0.85 : 1 }]}>
      <Text style={styles.fire}>⚖️</Text>
      <View style={styles.flex}>
        {info.trend !== null ? (
          <>
            <Text style={styles.title}>{info.trend.toFixed(1).replace('.', ',')} kg</Text>
            <Text style={styles.muted}>
              {info.rate !== null ? `${info.rate > 0 ? '+' : ''}${info.rate.toFixed(2).replace('.', ',')} kg / semaine` : 'Tendance en calcul…'}
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.title}>Poids & silhouette</Text>
            <Text style={styles.muted}>Pesées, mensurations et photos avant / après</Text>
          </>
        )}
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  fire: { fontSize: 30 },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  badgePill: { backgroundColor: colors.cardAlt, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { color: colors.text, fontWeight: '700', fontSize: 13 },
});
