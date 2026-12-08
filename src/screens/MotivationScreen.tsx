import React, { useCallback, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Card, Screen, SectionTitle } from '../components/ui';
import {
  BADGES,
  Challenge,
  checkBadges,
  getUnlockedBadges,
  loadMotivationStats,
  MotivationStats,
  weeklyChallenges,
} from '../motivation/motivation';
import { badgesNeeded, FREE_MASCOTS, MASCOTS } from '../mascots';
import { colors, radius, spacing } from '../theme';
import { formatDayMonth, formatShortDate } from '../utils/format';

export function ChallengeRow({ c }: { c: Challenge }) {
  const pct = Math.min(1, c.value / Math.max(c.target, 1));
  return (
    <View style={styles.ch}>
      <Text style={styles.chEmoji}>{c.done ? '✅' : c.emoji}</Text>
      <View style={styles.flex}>
        <Text style={[styles.chTitle, c.done && styles.chDone]}>{c.title}</Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: c.done ? colors.success : colors.accent }]} />
        </View>
      </View>
      <Text style={styles.chVal}>
        {c.unit === 'pas' ? `${Math.round(c.value / 1000)}k` : c.value}/{c.unit === 'pas' ? `${Math.round(c.target / 1000)}k` : c.target}
      </Text>
    </View>
  );
}

export default function MotivationScreen() {
  const navigation = useNavigation<any>();
  const [stats, setStats] = useState<MotivationStats | null>(null);
  const [unlocked, setUnlocked] = useState<Map<string, string>>(new Map());
  const [week, setWeek] = useState<{ monday: string; sunday: string; list: Challenge[] } | null>(null);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const w = await weeklyChallenges();
        setWeek(w);
        const s = await loadMotivationStats();
        setStats(s);
        await checkBadges(s);
        setUnlocked(await getUnlockedBadges());
      })().catch(() => undefined);
    }, [])
  );

  const count = unlocked.size;
  const locked = MASCOTS.filter((m) => !FREE_MASCOTS.includes(m.id));

  return (
    <Screen title="Motivation" subtitle="Séries, défis, badges et mascottes">
      <Pressable onPress={() => navigation.navigate('Dashboard')} style={styles.back} accessibilityLabel="Retour à l'accueil">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Accueil</Text>
      </Pressable>

      <Card>
        <View style={styles.row}>
          <Text style={styles.fire}>🔥</Text>
          <View style={styles.flex}>
            <Text style={styles.big}>
              {stats?.currentStreak ?? 0} jour{(stats?.currentStreak ?? 0) > 1 ? 's' : ''} d’affilée
            </Text>
            <Text style={styles.muted}>
              Record : {stats?.bestStreak ?? 0} jours · {stats?.activeToday ? 'journée validée ✅' : 'bouge aujourd’hui pour continuer la série'}
            </Text>
            <Text style={styles.small}>Jour actif = une séance, 15 min d’activité de la montre ou ton objectif de pas.</Text>
          </View>
        </View>
      </Card>

      <SectionTitle>Défis de la semaine</SectionTitle>
      <Card>
        {week ? (
          <>
            <Text style={styles.small}>
              Du {formatDayMonth(week.monday)} au {formatDayMonth(week.sunday)} · adaptés à tes dernières semaines
            </Text>
            {week.list.map((c) => (
              <ChallengeRow key={c.id} c={c} />
            ))}
          </>
        ) : null}
      </Card>

      <SectionTitle right={<Text style={styles.count}>{count}/{BADGES.length}</Text>}>Badges</SectionTitle>
      <Card>
        <View style={styles.grid}>
          {BADGES.map((b) => {
            const at = unlocked.get(b.id);
            const prog = stats ? b.progress(stats) : 0;
            return (
              <View key={b.id} style={[styles.badge, !at && styles.badgeLocked]} accessibilityLabel={`Badge ${b.name}${at ? '' : ' verrouillé'}`}>
                <Text style={[styles.badgeEmoji, !at && styles.dim]}>{b.emoji}</Text>
                <Text style={styles.badgeName} numberOfLines={1}>
                  {b.name}
                </Text>
                <Text style={styles.badgeDesc} numberOfLines={2}>
                  {b.desc}
                </Text>
                {at ? (
                  <Text style={styles.badgeDate}>{formatShortDate(at.slice(0, 10))}</Text>
                ) : (
                  <View style={styles.miniTrack}>
                    <View style={[styles.miniFill, { width: `${prog * 100}%` }]} />
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </Card>

      <SectionTitle>Mascottes à débloquer</SectionTitle>
      <Card>
        <Text style={styles.small}>Une nouvelle mascotte à chaque badge. Choisis-la dans Réglages → Apparence.</Text>
        <View style={styles.mGrid}>
          {locked.map((m) => {
            const need = badgesNeeded(m.id);
            const ok = need <= count;
            return (
              <View key={m.id} style={styles.mItem}>
                {m.thumb ? <Image source={m.thumb} style={[styles.mThumb, !ok && styles.lockedImg]} /> : null}
                <Text style={styles.mName}>{ok ? m.name : `🔒 ${need}`}</Text>
              </View>
            );
          })}
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  fire: { fontSize: 44 },
  big: { color: colors.text, fontSize: 24, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  count: { color: colors.accent, fontWeight: '800' },
  ch: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  chEmoji: { fontSize: 22 },
  chTitle: { color: colors.text, fontWeight: '600', marginBottom: 5 },
  chDone: { color: colors.success },
  chVal: { color: colors.textMuted, fontWeight: '700', minWidth: 52, textAlign: 'right' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { width: '31.5%', backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: 8, alignItems: 'center' },
  badgeLocked: { opacity: 0.75 },
  badgeEmoji: { fontSize: 28 },
  dim: { opacity: 0.3 },
  badgeName: { color: colors.text, fontWeight: '700', fontSize: 12, marginTop: 2 },
  badgeDesc: { color: colors.textDim, fontSize: 10, textAlign: 'center', minHeight: 26 },
  badgeDate: { color: colors.success, fontSize: 10, fontWeight: '700' },
  miniTrack: { width: '80%', height: 4, borderRadius: 2, backgroundColor: colors.background, overflow: 'hidden', marginTop: 3 },
  miniFill: { height: 4, backgroundColor: colors.accent },
  mGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: spacing.sm },
  mItem: { width: 62, alignItems: 'center' },
  mThumb: { width: 54, height: 54, borderRadius: 27 },
  lockedImg: { opacity: 0.2 },
  mName: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
});
