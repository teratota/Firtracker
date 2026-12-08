import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useKeepAwake } from 'expo-keep-awake';
import { Button, Card, Screen } from '../components/ui';
import ExerciseAnimation from '../components/ExerciseAnimation';
import { celebrate } from '../components/MascotCelebration';
import { MOBILITY_ROUTINES, MobilityRoutine, routineSeconds } from '../data/mobility';
import { saveWorkout } from '../db/database';
import { achievementsAfterWorkout } from '../motivation/achievements';
import { colors, radius, spacing } from '../theme';
import { todayISO } from '../utils/format';

/** Liste des routines → lecture guidée exercice par exercice, avec chrono. */
export default function MobilityScreen() {
  const navigation = useNavigation<any>();
  const [routine, setRoutine] = useState<MobilityRoutine | null>(null);

  if (routine) return <Player routine={routine} onExit={() => setRoutine(null)} />;

  return (
    <Screen title="Échauffement & étirements" subtitle="Routines guidées, chronométrées">
      <Pressable onPress={() => navigation.navigate('Workouts')} style={styles.back} accessibilityLabel="Retour aux séances">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Séances</Text>
      </Pressable>
      {MOBILITY_ROUTINES.map((r) => (
        <Pressable key={r.id} onPress={() => setRoutine(r)} accessibilityLabel={`Routine ${r.name}`}>
          <Card>
            <View style={styles.row}>
              <Text style={styles.emoji}>{r.emoji}</Text>
              <View style={styles.flex}>
                <Text style={styles.title}>{r.name}</Text>
                <Text style={styles.muted}>
                  {Math.round(routineSeconds(r) / 60)} min · {r.steps.length} exercices
                </Text>
                <Text style={styles.small}>{r.when}</Text>
              </View>
              <Ionicons name="play-circle" size={36} color={colors.accent} />
            </View>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

function Player({ routine, onExit }: { routine: MobilityRoutine; onExit: () => void }) {
  useKeepAwake();
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(routine.steps[0].sec * (routine.steps[0].sides ? 2 : 1));
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const started = useRef(Date.now());
  const step = routine.steps[idx];
  const total = step.sec * (step.sides ? 2 : 1);
  const secondSide = step.sides && left <= step.sec;

  const goto = useCallback(
    (i: number) => {
      if (i >= routine.steps.length) {
        setDone(true);
        Vibration.vibrate([0, 200, 100, 200, 100, 400]);
        return;
      }
      const s = routine.steps[Math.max(0, i)];
      setIdx(Math.max(0, i));
      setLeft(s.sec * (s.sides ? 2 : 1));
      Vibration.vibrate(250);
    },
    [routine]
  );

  useEffect(() => {
    if (paused || done) return;
    const t = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(t);
  }, [paused, done, idx]);

  // Signaux sonores / vibrations et passage automatique à l'exercice suivant.
  useEffect(() => {
    if (done || paused) return;
    if (left === 0) goto(idx + 1);
    else if (step.sides && left === step.sec) Vibration.vibrate([0, 120, 80, 120]);
    else if (left <= 3) Vibration.vibrate(60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  const finish = async () => {
    const minutes = Math.max(1, Math.round((Date.now() - started.current) / 60000));
    try {
      const id = await saveWorkout(
        { title: `${routine.emoji} ${routine.name}`, category: 'Hybride', date: todayISO(), notes: 'Routine guidée', calories: Math.round(minutes * 3.5) },
        [{ exercise_name: routine.name, set_number: 1, reps: null, weight_kg: null, distance_km: null, duration_minutes: minutes }]
      );
      const extra = await achievementsAfterWorkout(id);
      celebrate({ mood: 'joie', title: extra.title ?? 'Corps prêt et délié ! 🧘', text: [`${minutes} min enregistrées`, ...extra.lines].join('\n') });
    } catch {
      /* l'enregistrement est facultatif */
    }
    onExit();
  };

  if (done) {
    return (
      <Screen title={routine.name}>
        <Card>
          <Text style={styles.doneEmoji}>🎉</Text>
          <Text style={[styles.title, styles.center]}>Routine terminée</Text>
          <Text style={[styles.muted, styles.center]}>Bravo ! Enregistre-la pour ta série de jours actifs.</Text>
          <Button label="Enregistrer et terminer" onPress={finish} style={styles.mt} />
          <Button label="Quitter sans enregistrer" variant="ghost" onPress={onExit} style={styles.mt} />
        </Card>
      </Screen>
    );
  }

  const next = routine.steps[idx + 1];
  return (
    <Screen title={routine.name} subtitle={`Exercice ${idx + 1} / ${routine.steps.length}`}>
      <View style={styles.progress}>
        {routine.steps.map((_, i) => (
          <View key={i} style={[styles.seg, { backgroundColor: i < idx ? colors.accent : i === idx ? colors.text : colors.cardAlt }]} />
        ))}
      </View>
      <Card>
        <Text style={styles.stepName}>
          {step.emoji} {step.name}
        </Text>
        {step.sides ? <Text style={styles.side}>{secondSide ? '↪️ Deuxième côté' : '↩️ Premier côté'}</Text> : null}
        {step.anim ? <ExerciseAnimation name={step.anim} height={180} style={styles.mt} /> : null}
        <Text style={styles.tip}>{step.tip}</Text>
        <Text style={styles.timer}>{left}</Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(1 - left / total) * 100}%` }]} />
        </View>
        <View style={styles.controls}>
          <Pressable onPress={() => goto(idx - 1)} style={styles.ctrl} accessibilityLabel="Exercice précédent">
            <Ionicons name="play-skip-back" size={24} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => setPaused((p) => !p)} style={[styles.ctrl, styles.ctrlMain]} accessibilityLabel={paused ? 'Reprendre' : 'Pause'}>
            <Ionicons name={paused ? 'play' : 'pause'} size={30} color="#fff" />
          </Pressable>
          <Pressable onPress={() => goto(idx + 1)} style={styles.ctrl} accessibilityLabel="Exercice suivant">
            <Ionicons name="play-skip-forward" size={24} color={colors.text} />
          </Pressable>
        </View>
        {next ? (
          <Text style={styles.next}>
            Ensuite : {next.emoji} {next.name}
          </Text>
        ) : null}
      </Card>
      <Button label="Arrêter la routine" variant="ghost" onPress={onExit} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  emoji: { fontSize: 34 },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  center: { textAlign: 'center' },
  mt: { marginTop: spacing.sm },
  doneEmoji: { fontSize: 60, textAlign: 'center' },
  progress: { flexDirection: 'row', gap: 4, marginBottom: spacing.md },
  seg: { flex: 1, height: 5, borderRadius: 3 },
  stepName: { color: colors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  side: { color: colors.accent, fontWeight: '700', textAlign: 'center', marginTop: 4 },
  tip: { color: colors.textMuted, fontSize: 15, textAlign: 'center', marginTop: spacing.md, lineHeight: 21 },
  timer: { color: colors.text, fontSize: 72, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 28, marginTop: spacing.lg },
  ctrl: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.cardAlt, alignItems: 'center', justifyContent: 'center' },
  ctrlMain: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.accent },
  next: { color: colors.textDim, textAlign: 'center', marginTop: spacing.md },
});
