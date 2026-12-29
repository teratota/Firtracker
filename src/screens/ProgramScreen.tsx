import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Button, Card, Screen, SectionTitle } from '../components/ui';
import { daysOf, exerciseTarget, findProgram, isDeloadWeek, nextSession, ProgramProgress, PROGRAMS, ProgramTemplate, totalSessions } from '../programs/programs';
import { readProgram, saveProgram } from '../programs/store';
import { colors, radius, spacing } from '../theme';
import { formatShortDate, todayISO } from '../utils/format';

/** Programmes sur plusieurs semaines : choix, progression semaine par semaine, prochaine séance. */
export default function ProgramScreen() {
  const navigation = useNavigation<any>();
  const [progress, setProgress] = useState<ProgramProgress | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      readProgram().then(setProgress).catch(() => undefined);
    }, [])
  );

  const active = progress ? findProgram(progress.templateId) : null;
  const next = active && progress ? nextSession(active, progress) : null;

  const start = (t: ProgramTemplate) => {
    const go = async () => {
      const p = { templateId: t.id, startDate: todayISO(), done: [] };
      await saveProgram(p);
      setProgress(p);
    };
    if (progress && active) {
      Alert.alert('Changer de programme', `Arrêter « ${active.name} » et commencer « ${t.name} » ?`, [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Commencer', onPress: go },
      ]);
    } else go();
  };

  const stop = () => {
    if (!active) return;
    Alert.alert('Arrêter le programme', `Arrêter « ${active.name} » ? Tes séances déjà faites restent dans l'historique.`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Arrêter',
        style: 'destructive',
        onPress: async () => {
          await saveProgram(null);
          setProgress(null);
        },
      },
    ]);
  };

  /** Appui long sur une case : la marquer faite / à faire. */
  const toggleDone = async (key: string) => {
    if (!progress) return;
    const done = progress.done.includes(key) ? progress.done.filter((k) => k !== key) : [...progress.done, key];
    const p = { ...progress, done };
    setProgress(p);
    await saveProgram(p);
  };

  return (
    <Screen title="Programme" subtitle="Plusieurs semaines de séances, avec une progression suivie">
      <Pressable onPress={() => navigation.navigate('Workouts')} style={styles.back} accessibilityLabel="Retour aux séances">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Séances</Text>
      </Pressable>

      {active && progress ? (
        <>
          <Card>
            <Text style={styles.big}>{active.name}</Text>
            <Text style={styles.small}>
              Commencé le {formatShortDate(progress.startDate)} · {progress.done.length}/{totalSessions(active)} séances
            </Text>
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${Math.min(100, (progress.done.length / totalSessions(active)) * 100)}%` }]} />
            </View>
            {next ? (
              <>
                <Text style={styles.nextTitle}>
                  Prochaine : semaine {next.week} · séance {next.day.name}
                  {next.deload ? ' · décharge' : ''}
                </Text>
                {next.day.exercises.map((e) => (
                  <Text key={e.name} style={styles.small}>
                    {e.name} · {exerciseTarget(e)}
                  </Text>
                ))}
                {next.day.note ? <Text style={styles.small}>{next.day.note}</Text> : null}
                {next.deload && next.day.category !== 'Cardio' ? (
                  <Text style={styles.small}>
                    Semaine plus légère en musculation : une série de moins et −10 % de charge pour récupérer avant de repartir plus fort.
                  </Text>
                ) : null}
                <Button
                  label="Faire cette séance"
                  onPress={() => navigation.navigate('Workouts', { loadProgram: Date.now() })}
                  style={styles.mt}
                />
              </>
            ) : (
              <Text style={styles.nextTitle}>🎉 Programme terminé ! Choisis-en un autre ci-dessous.</Text>
            )}
            <Button label="Arrêter le programme" variant="ghost" small onPress={stop} style={styles.mt} />
          </Card>

          <SectionTitle right={<Text style={styles.hint}>Appui long = cocher</Text>}>Semaine par semaine</SectionTitle>
          <Card>
            {Array.from({ length: active.weeks }, (_, i) => i + 1).map((w) => (
              <View key={w} style={styles.weekRow}>
                <Text style={styles.weekLabel}>
                  S{w}
                  {isDeloadWeek(active, w) ? ' 🌙' : ''}
                </Text>
                {daysOf(active, w).map((d, di) => {
                  const key = `${w}-${di}`;
                  const done = progress.done.includes(key);
                  const isNext = next?.key === key;
                  return (
                    <Pressable
                      key={key}
                      onLongPress={() => toggleDone(key)}
                      delayLongPress={400}
                      accessibilityLabel={`Semaine ${w}, séance ${d.name}${done ? ', faite' : ''}`}
                      style={[styles.cell, done && styles.cellDone, isNext && styles.cellNext]}
                    >
                      <Text style={[styles.cellText, done && styles.cellTextDone]} numberOfLines={1}>
                        {done ? '✓' : d.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
            <Text style={styles.small}>🌙 = semaine de décharge</Text>
          </Card>
        </>
      ) : (
        <Card>
          <Text style={styles.muted}>
            Choisis un programme : la séance du jour est prête en un clic dans l'onglet Séances, et la charge de chaque exercice
            augmente au fil des semaines grâce à la suggestion de charge.
          </Text>
        </Card>
      )}

      <SectionTitle>{active ? 'Autres programmes' : 'Programmes'}</SectionTitle>
      {PROGRAMS.filter((t) => t.id !== active?.id).map((t) => (
        <Card key={t.id}>
          <Pressable onPress={() => setOpen(open === t.id ? null : t.id)} accessibilityLabel={`Détail ${t.name}`}>
            <View style={styles.tplHead}>
              <View style={styles.flex}>
                <Text style={styles.tplName}>{t.name}</Text>
                <Text style={styles.small}>
                  {t.level} · {t.equipment} · {t.days.length} séances/sem · {t.weeks} semaines
                </Text>
              </View>
              <Ionicons name={open === t.id ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textMuted} />
            </View>
            <Text style={styles.muted}>{t.description}</Text>
          </Pressable>
          {open === t.id && t.schedule ? <Text style={styles.small}>Semaine 1 (le contenu évolue chaque semaine) :</Text> : null}
          {open === t.id
            ? t.days.map((d) => (
                <View key={d.name} style={styles.dayBox}>
                  <Text style={styles.dayName}>Séance {d.name}</Text>
                  {d.exercises.map((e) => (
                    <Text key={e.name} style={styles.small}>
                      {e.name} · {exerciseTarget(e)}
                    </Text>
                  ))}
                </View>
              ))
            : null}
          <Button label="Commencer ce programme" variant="secondary" small onPress={() => start(t)} style={styles.mt} />
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  flex: { flex: 1 },
  mt: { marginTop: spacing.sm },
  big: { color: colors.text, fontSize: 22, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 14, marginTop: 4 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  hint: { color: colors.textDim, fontSize: 11 },
  bar: { height: 8, backgroundColor: colors.cardAlt, borderRadius: radius.pill, marginTop: spacing.sm, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: colors.accent, borderRadius: radius.pill },
  nextTitle: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: spacing.md },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  weekLabel: { color: colors.textMuted, width: 44, fontWeight: '700', fontSize: 12 },
  cell: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.cardAlt,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  cellDone: { backgroundColor: colors.successSoft },
  cellNext: { borderColor: colors.accent },
  cellText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  cellTextDone: { color: colors.success },
  tplHead: { flexDirection: 'row', alignItems: 'center' },
  tplName: { color: colors.text, fontSize: 17, fontWeight: '700' },
  dayBox: { marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  dayName: { color: colors.text, fontWeight: '700', marginBottom: 2 },
});
