import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Card, Chip, EmptyText, Screen, SectionTitle } from '../components/ui';
import LineChart from '../components/LineChart';
import {
  ExerciseRecord,
  exerciseHistory,
  getRecords,
  muscleLabel,
  paceLabel,
  weeklyMuscleSets,
} from '../progress/records';
import { Muscle } from '../data/muscles';
import { colors, radius, spacing } from '../theme';
import { formatShortDate } from '../utils/format';

type Filter = 'tous' | 'force' | 'cardio';

/** Recommandation courante : 10 à 20 séries par muscle et par semaine pour progresser. */
const VOL_LOW = 10;
const VOL_HIGH = 20;

export default function ProgressScreen() {
  const navigation = useNavigation<any>();
  const [records, setRecords] = useState<ExerciseRecord[]>([]);
  const [filter, setFilter] = useState<Filter>('tous');
  const [selected, setSelected] = useState<string | null>(null);
  const [history, setHistory] = useState<{ date: string; value: number; detail: string }[]>([]);
  const [weeks, setWeeks] = useState<{ weekStart: string; sets: Partial<Record<Muscle, number>> }[]>([]);
  const [width, setWidth] = useState(320);

  useFocusEffect(
    useCallback(() => {
      getRecords().then((r) => {
        setRecords(r);
        setSelected((cur) => cur ?? r.find((x) => x.kind === 'force')?.name ?? r[0]?.name ?? null);
      });
      weeklyMuscleSets(8).then(setWeeks);
    }, [])
  );

  useFocusEffect(
    useCallback(() => {
      if (selected) exerciseHistory(selected).then(setHistory);
    }, [selected])
  );

  const list = records.filter((r) => filter === 'tous' || (filter === 'force' ? r.kind !== 'cardio' : r.kind === 'cardio'));
  const sel = records.find((r) => r.name === selected) ?? null;
  const inner = Math.max(200, width - spacing.md * 2);

  const thisWeek = weeks[weeks.length - 1]?.sets ?? {};
  const muscleRows = useMemo(() => {
    const totals = new Map<Muscle, number>();
    for (const w of weeks.slice(-4)) for (const [m, v] of Object.entries(w.sets)) totals.set(m as Muscle, (totals.get(m as Muscle) ?? 0) + (v ?? 0));
    return [...totals.entries()]
      .map(([m, t]) => ({ m, avg: t / 4, now: thisWeek[m] ?? 0 }))
      .sort((a, b) => b.avg - a.avg);
  }, [weeks, thisWeek]);

  const unit = sel?.kind === 'cardio' ? 'km' : sel?.kind === 'force' ? 'kg' : 'reps';

  return (
    <Screen title="Records & progression" subtitle="Tes meilleures perfs et ton volume par muscle">
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Pressable onPress={() => navigation.navigate('Workouts')} style={styles.back} accessibilityLabel="Retour aux séances">
          <Ionicons name="chevron-back" size={18} color={colors.accent} />
          <Text style={styles.backText}>Séances</Text>
        </Pressable>

        {sel ? (
          <Card>
            <Text style={styles.title}>{sel.name}</Text>
            <Text style={styles.small}>
              {sel.sessions} séance{sel.sessions > 1 ? 's' : ''} · record le {formatShortDate(sel.recordDate)}
            </Text>
            <View style={styles.stats}>
              {sel.kind === 'force' ? (
                <>
                  <Stat label="Max estimé (1 rép.)" value={`${sel.best1rm} kg`} />
                  <Stat label="Plus lourd" value={`${sel.heaviest} kg × ${sel.heaviestReps}`} />
                </>
              ) : sel.kind === 'cardio' ? (
                <>
                  <Stat label="Plus longue" value={`${sel.longestKm?.toFixed(1)} km`} />
                  <Stat label="Meilleure allure" value={sel.bestPace ? paceLabel(sel.bestPace) : '—'} />
                </>
              ) : (
                <Stat label="Max d'affilée" value={`${sel.mostReps} reps`} />
              )}
            </View>
            {history.length > 1 ? (
              <>
                <LineChart
                  width={inner - spacing.md * 2}
                  format={(v) => v.toFixed(0)}
                  xLabels={history
                    .map((h, i) => ({ x: i, label: `${Number(h.date.slice(8))}/${Number(h.date.slice(5, 7))}` }))
                    .filter((_, i, a) => a.length <= 6 || i % Math.ceil(a.length / 6) === 0)}
                  series={[{ points: history.map((h, i) => ({ x: i, y: h.value })), color: colors.accent, dots: true }]}
                />
                <Text style={styles.small}>
                  {sel.kind === 'force' ? 'Max estimé par séance (kg)' : `Meilleure série par séance (${unit})`} · dernière :{' '}
                  {history[history.length - 1].detail}
                </Text>
              </>
            ) : (
              <Text style={styles.small}>Refais cet exercice pour voir ta courbe de progression.</Text>
            )}
          </Card>
        ) : null}

        <SectionTitle
          right={
            <View style={styles.chips}>
              {(['tous', 'force', 'cardio'] as Filter[]).map((f) => (
                <Chip key={f} label={f === 'tous' ? 'Tous' : f === 'force' ? 'Muscu' : 'Cardio'} selected={filter === f} onPress={() => setFilter(f)} />
              ))}
            </View>
          }
        >
          Records
        </SectionTitle>
        <Card>
          {list.length ? (
            list.map((r) => (
              <Pressable
                key={r.name}
                onPress={() => setSelected(r.name)}
                style={[styles.rec, r.name === selected && styles.recOn]}
                accessibilityLabel={`Record ${r.name}`}
              >
                <Text style={styles.trophy}>{r.kind === 'cardio' ? '🏃' : '🏆'}</Text>
                <View style={styles.flex}>
                  <Text style={styles.recName} numberOfLines={1}>
                    {r.name}
                  </Text>
                  <Text style={styles.small}>{formatShortDate(r.recordDate)}</Text>
                </View>
                <Text style={styles.recVal}>
                  {r.kind === 'force'
                    ? `${r.best1rm} kg`
                    : r.kind === 'cardio'
                      ? `${r.longestKm?.toFixed(1)} km`
                      : `${r.mostReps} reps`}
                </Text>
              </Pressable>
            ))
          ) : (
            <EmptyText>Enregistre des séances : tes records apparaîtront ici.</EmptyText>
          )}
        </Card>

        <SectionTitle>Volume par muscle</SectionTitle>
        <Card>
          <Text style={styles.small}>
            Séries cette semaine (moyenne sur 4 semaines). Repère : {VOL_LOW} à {VOL_HIGH} séries par semaine et par muscle pour progresser.
          </Text>
          {muscleRows.length ? (
            muscleRows.map((r) => {
              const pct = Math.min(1, r.now / VOL_HIGH);
              const col = r.now >= VOL_LOW ? (r.now > VOL_HIGH ? colors.warning : colors.success) : colors.accent;
              return (
                <View key={r.m} style={styles.vol}>
                  <Text style={styles.volLabel}>{muscleLabel(r.m)}</Text>
                  <View style={styles.volTrack}>
                    <View style={[styles.volLow, { left: `${(VOL_LOW / VOL_HIGH) * 100}%` }]} />
                    <View style={[styles.volFill, { width: `${pct * 100}%`, backgroundColor: col }]} />
                  </View>
                  <Text style={styles.volVal}>
                    {Math.round(r.now)} <Text style={styles.small}>({r.avg.toFixed(0)})</Text>
                  </Text>
                </View>
              );
            })
          ) : (
            <EmptyText>Pas encore de séance de musculation ces dernières semaines.</EmptyText>
          )}
        </Card>
      </View>
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statVal}>{value}</Text>
      <Text style={styles.small}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  small: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  stats: { flexDirection: 'row', gap: 8, marginVertical: spacing.md },
  stat: { flex: 1, backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: 10 },
  statVal: { color: colors.text, fontSize: 18, fontWeight: '800' },
  chips: { flexDirection: 'row', gap: 6 },
  rec: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 6, borderRadius: radius.sm },
  recOn: { backgroundColor: colors.cardAlt },
  trophy: { fontSize: 20 },
  recName: { color: colors.text, fontWeight: '700' },
  recVal: { color: colors.accent, fontWeight: '800' },
  vol: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  volLabel: { color: colors.textMuted, width: 110, fontSize: 13 },
  volTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  volLow: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: colors.textDim },
  volFill: { height: 8, borderRadius: 4 },
  volVal: { color: colors.text, fontWeight: '700', width: 52, textAlign: 'right' },
});
