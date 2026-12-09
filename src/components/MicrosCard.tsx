import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getMicrosByDay } from '../db/database';
import { readBodyProfile } from '../body/body';
import { analyzeMicros, MicroStatus, worstMicros } from '../nutrition/micros';
import { colors, radius, spacing } from '../theme';
import { isoDaysAgo } from '../utils/format';

const fmt = (v: number, dec: number) => v.toFixed(dec).replace('.', ',');

/** Micronutriments des 7 derniers jours (hors aujourd'hui) : manques et excès de sel. */
export default function MicrosCard({ refreshKey }: { refreshKey?: number }) {
  const [list, setList] = useState<MicroStatus[] | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const [days, profile] = await Promise.all([getMicrosByDay(isoDaysAgo(7), isoDaysAgo(1)), readBodyProfile()]);
    setList(analyzeMicros(days as any, profile.sex));
  }, []);

  useEffect(() => {
    load().catch(() => setList([]));
  }, [load, refreshKey]);

  if (!list) return null;
  if (!list.length) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>🔬 Micronutriments</Text>
        <Text style={styles.small}>
          Après 2 jours bien remplis (aliments Ciqual, plats, étiquettes ou codes-barres), tu verras ici tes apports en fibres, fer,
          calcium, vitamines… sur la semaine.
        </Text>
      </View>
    );
  }
  const worst = worstMicros(list);
  return (
    <View style={styles.card}>
      <Pressable onPress={() => setOpen(!open)} style={styles.head} accessibilityLabel="Détail des micronutriments">
        <View style={styles.flex}>
          <Text style={styles.title}>🔬 Micronutriments · 7 jours</Text>
          <Text style={styles.small}>
            {worst.length
              ? worst
                  .map((m) => (m.def.limit ? `${m.def.label} trop élevé ${m.badDays} j/${m.days}` : `${m.def.label} bas ${m.badDays} j/${m.days}`))
                  .join(' · ')
              : `Rien de manquant sur ${list[0].days} jours analysés 👍`}
          </Text>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
      </Pressable>
      {worst.map((m) => (
        <Text key={m.def.key} style={styles.tip}>
          💡 {m.def.label} : {m.def.sources}.
        </Text>
      ))}
      {open
        ? list.map((m) => {
            const good = m.def.limit ? m.pct <= 100 : m.pct >= 90;
            const mid = !good && (m.def.limit ? m.pct <= 130 : m.pct >= 70);
            const color = good ? colors.success : mid ? colors.warning : colors.danger;
            return (
              <View key={m.def.key} style={styles.row}>
                <Text style={styles.label}>{m.def.label}</Text>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${Math.min(100, m.pct)}%`, backgroundColor: color }]} />
                </View>
                <Text style={styles.val}>
                  {fmt(m.avg, m.def.dec)} / {fmt(m.ref, m.def.dec)} {m.def.unit}
                </Text>
              </View>
            );
          })
        : null}
      {open ? (
        <Text style={styles.small}>
          Moyenne par jour, comparée aux références ANSES (le sel est un maximum). Les jours peu renseignés sont ignorés ; les aliments
          sans micronutriments connus sont extrapolés.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  small: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  tip: { color: colors.textMuted, fontSize: 12, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  label: { color: colors.text, fontSize: 12, width: 90 },
  track: { flex: 1, height: 8, borderRadius: 999, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 999 },
  val: { color: colors.textMuted, fontSize: 11, width: 100, textAlign: 'right' },
});
