import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Button, Card, Chip, EmptyText, Screen, SectionTitle } from '../components/ui';
import { loadChallenge } from '../profiles/challenge';
import { ProfileScore, rankings, totalPoints } from '../profiles/challengeMath';
import { colors, radius, spacing } from '../theme';
import { formatShortDate } from '../utils/format';

const MEDALS = ['🥇', '🥈', '🥉'];
const fmt = (v: number) => Math.round(v).toLocaleString('fr-FR');

/** Défi de la semaine entre les profils du téléphone. */
export default function ChallengeScreen() {
  const navigation = useNavigation<any>();
  const [offset, setOffset] = useState<0 | -1>(0);
  const [data, setData] = useState<{ from: string; to: string; scores: ProfileScore[] } | null>(null);

  useFocusEffect(
    useCallback(() => {
      setData(null);
      loadChallenge(offset).then(setData).catch(() => setData({ from: '', to: '', scores: [] }));
    }, [offset])
  );

  const ranks = data ? rankings(data.scores) : [];
  const pts = totalPoints(ranks);
  const podium = data ? [...data.scores].sort((a, b) => (pts[b.id] ?? 0) - (pts[a.id] ?? 0)) : [];
  const byId = new Map(data?.scores.map((s) => [s.id, s]) ?? []);

  return (
    <Screen title="Défi de la semaine" subtitle="Entre les profils du téléphone">
      <Pressable onPress={() => navigation.navigate('Profiles')} style={styles.back} accessibilityLabel="Retour aux profils">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Profils</Text>
      </Pressable>
      <View style={styles.chips}>
        <Chip label="Cette semaine" selected={offset === 0} onPress={() => setOffset(0)} />
        <Chip label="Semaine dernière" selected={offset === -1} onPress={() => setOffset(-1)} />
      </View>

      {!data ? (
        <ActivityIndicator color={colors.accent} style={styles.mt} />
      ) : data.scores.length < 2 ? (
        <Card>
          <EmptyText>Ajoute un deuxième profil (conjoint, enfant, coloc…) pour lancer un défi.</EmptyText>
          <Button label="Ajouter un profil" onPress={() => navigation.navigate('Profiles')} style={styles.mt} />
        </Card>
      ) : (
        <>
          <Card>
            <Text style={styles.small}>
              Du {formatShortDate(data.from)} au {formatShortDate(data.to)} · 3 points au 1er de chaque critère, 2 au 2e, 1 au 3e
            </Text>
            {podium.map((s, i) => (
              <View key={s.id} style={[styles.podiumRow, i === 0 && (pts[s.id] ?? 0) > 0 && styles.leader]}>
                <Text style={styles.medal}>{(pts[s.id] ?? 0) > 0 ? MEDALS[i] ?? `${i + 1}.` : '·'}</Text>
                <Text style={styles.emoji}>{s.emoji}</Text>
                <Text style={[styles.name, styles.flex]}>{s.name}</Text>
                <Text style={styles.points}>{pts[s.id] ?? 0} pts</Text>
              </View>
            ))}
          </Card>

          {ranks.length ? (
            ranks.map((r) => (
              <React.Fragment key={r.metric.key}>
                <SectionTitle>
                  {r.metric.emoji} {r.metric.label}
                </SectionTitle>
                <Card>
                  {r.rows.map((row) => {
                    const s = byId.get(row.id)!;
                    const max = Math.max(1, r.rows[0].value);
                    return (
                      <View key={row.id} style={styles.metricRow}>
                        <Text style={styles.rowName}>
                          {s.emoji} {s.name}
                        </Text>
                        <View style={styles.track}>
                          <View style={[styles.fill, { width: `${(row.value / max) * 100}%`, opacity: row.rank === 1 ? 1 : 0.55 }]} />
                        </View>
                        <Text style={styles.rowVal}>
                          {fmt(row.value)} {r.metric.unit}
                        </Text>
                      </View>
                    );
                  })}
                </Card>
              </React.Fragment>
            ))
          ) : (
            <EmptyText>Pas encore assez de données cette semaine : une séance, de l'eau ou des repas notés suffisent pour commencer.</EmptyText>
          )}
          <Text style={styles.small}>
            Les pas viennent de Health Connect et ne comptent que si au moins deux profils en ont. Eau : jours à 1,5 L ou plus. Repas : jours à
            800 kcal notées ou plus.
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  flex: { flex: 1 },
  mt: { marginTop: spacing.md },
  chips: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  small: { color: colors.textDim, fontSize: 12, marginTop: 4, marginBottom: 4 },
  podiumRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 8, borderRadius: radius.md },
  leader: { backgroundColor: colors.warningSoft },
  medal: { fontSize: 22, width: 30, textAlign: 'center', color: colors.textMuted },
  emoji: { fontSize: 24 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  points: { color: colors.text, fontSize: 16, fontWeight: '800' },
  metricRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4 },
  rowName: { color: colors.text, fontSize: 13, width: 100 },
  track: { flex: 1, height: 10, borderRadius: 999, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  fill: { height: 10, borderRadius: 999, backgroundColor: colors.accent },
  rowVal: { color: colors.textMuted, fontSize: 12, width: 70, textAlign: 'right' },
});
