import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme';
import { fmtMin, hhmm, scoreLabel, SleepOverview } from '../sleep/sleep';
import { ScoreRing, StageBar } from './SleepCharts';

interface Props {
  overview: SleepOverview | null;
  /** Jour affiché par l'accueil (la nuit qui se termine ce jour-là). */
  date: string;
  onOpen: () => void;
}

/** Tuile Sommeil de l'accueil : durée, score, horaires, phases et indice de récupération. */
export default function SleepCard({ overview, date, onOpen }: Props) {
  const day = overview?.days.find((d) => d.date === date) ?? null;
  const night = day?.night ?? null;
  const rec = overview?.recovery;
  const showRec = rec && overview?.days[overview.days.length - 1]?.date === date;
  return (
    <Pressable
      onPress={onOpen}
      accessibilityLabel="Ouvrir le suivi du sommeil"
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.85 : 1 }]}
    >
      {night ? (
        <>
          <View style={styles.row}>
            <View style={styles.flex}>
              <Text style={styles.big}>{fmtMin(night.duration_min)}</Text>
              <Text style={styles.muted}>
                {hhmm(night.start_time)} → {hhmm(night.end_time)} · {scoreLabel(day!.score ?? 0)}
              </Text>
            </View>
            <ScoreRing score={day!.score} size={64} label="score" />
          </View>
          <StageBar night={night} />
          {night.hasStages ? (
            <Text style={styles.small}>
              Profond {fmtMin(night.deep_min)} · Paradoxal {fmtMin(night.rem_min)} · Éveil {fmtMin(night.awake_min)}
            </Text>
          ) : null}
          {day!.naps.length ? (
            <Text style={styles.small}>
              + {day!.naps.length} sieste{day!.naps.length > 1 ? 's' : ''} ({fmtMin(day!.naps.reduce((t, n) => t + n.duration_min, 0))})
            </Text>
          ) : null}
          {showRec ? (
            <View style={styles.rec}>
              <Text style={styles.recTitle}>
                🔋 Forme du jour {rec!.score}/100 · {rec!.label}
              </Text>
              <Text style={styles.small}>{rec!.advice}</Text>
              {rec!.heart?.note ? <Text style={styles.small}>❤️ {rec!.heart.note}</Text> : null}
            </View>
          ) : null}
        </>
      ) : (
        <View style={styles.row}>
          <Text style={styles.moon}>🌙</Text>
          <View style={styles.flex}>
            <Text style={styles.title}>Pas de nuit enregistrée</Text>
            <Text style={styles.muted}>
              Porte ta montre la nuit (Samsung Health → Health Connect) ou ajoute ta nuit à la main.
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, gap: 10, marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  big: { color: colors.text, fontSize: 30, fontWeight: '800' },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  small: { color: colors.textMuted, fontSize: 12 },
  moon: { fontSize: 30 },
  rec: { backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: 10, gap: 2 },
  recTitle: { color: colors.text, fontWeight: '700' },
});
