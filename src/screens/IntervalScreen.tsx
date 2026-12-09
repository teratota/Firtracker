import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, Vibration, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import * as Speech from 'expo-speech';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Storage } from 'expo-sqlite/kv-store';
import { Button, Card, Chip, Field, Screen, SectionTitle } from '../components/ui';
import { buildPhases, DEFAULT_CONFIG, IntervalConfig, MODES, phaseAt, sessionTitle, totalSeconds } from '../intervals/intervals';
import { getSettings, saveWorkout } from '../db/database';
import { estimateWorkoutKcal } from '../data/exercises';
import { colors, radius, spacing } from '../theme';
import { formatClock, todayISO } from '../utils/format';
import type { NewWorkoutSet } from '../types';

const KEY = 'fittracker.intervals';
const KEEP_AWAKE_TAG = 'intervals';

function readConfig(): IntervalConfig {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? { ...DEFAULT_CONFIG, ...JSON.parse(raw) } : DEFAULT_CONFIG;
  } catch {
    return DEFAULT_CONFIG;
  }
}

const say = (text: string, on: boolean) => {
  if (!on) return;
  Speech.stop();
  Speech.speak(text, { language: 'fr-FR', rate: 1.05 });
};

/** Minuteur d'intervalles plein écran : Tabata, EMOM, AMRAP, circuit, avec voix et vibrations. */
export default function IntervalScreen() {
  const navigation = useNavigation<any>();
  const [cfg, setCfg] = useState<IntervalConfig>(readConfig);
  const [voice, setVoice] = useState(true);
  /** Secondes écoulées avant la dernière reprise. */
  const [base, setBase] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(false);
  const [exText, setExText] = useState(cfg.exercises.join('\n'));
  const lastCue = useRef<string>('');

  const phases = useMemo(() => buildPhases(cfg), [cfg]);
  const total = totalSeconds(phases);
  const running = startedAt !== null;
  const elapsed = base + (running ? (now - startedAt) / 1000 : 0);
  const active = base > 0 || running;
  const pos = active ? phaseAt(phases, elapsed) : null;
  const phase = pos ? phases[pos.index] : null;
  const remaining = pos ? Math.ceil(pos.remaining) : 0;

  const update = (patch: Partial<IntervalConfig>) => {
    const next = { ...cfg, ...patch };
    setCfg(next);
    Storage.setItemSync(KEY, JSON.stringify(next));
  };

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(id);
  }, [running]);

  // Annonces : changement de phase, 3-2-1, fin.
  useEffect(() => {
    if (!running) return;
    if (!pos) {
      setStartedAt(null);
      setBase(total);
      setDone(true);
      Vibration.vibrate([0, 600, 200, 600]);
      say('Terminé, bravo !', voice);
      deactivateKeepAwake(KEEP_AWAKE_TAG);
      return;
    }
    const p = phases[pos.index];
    const cueStart = `start-${pos.index}`;
    if (lastCue.current !== cueStart && pos.remaining > p.seconds - 0.6) {
      lastCue.current = cueStart;
      Vibration.vibrate(p.kind === 'work' ? 400 : 150);
      say(p.kind === 'work' ? (cfg.mode === 'circuit' ? p.label : 'Go !') : p.label.split(' · ')[0], voice);
    }
    if (remaining <= 3 && remaining >= 1 && p.seconds > 5) {
      const cue = `${pos.index}-${remaining}`;
      if (lastCue.current !== cue) {
        lastCue.current = cue;
        Vibration.vibrate(80);
        say(String(remaining), voice);
      }
    }
  }, [running, pos, remaining, phases, total, voice, cfg.mode]);

  useEffect(
    () => () => {
      Speech.stop();
      deactivateKeepAwake(KEEP_AWAKE_TAG);
    },
    []
  );

  const start = () => {
    setDone(false);
    lastCue.current = '';
    setNow(Date.now());
    setStartedAt(Date.now());
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
  };
  const pause = () => {
    setBase(elapsed);
    setStartedAt(null);
    Speech.stop();
  };
  const reset = () => {
    setStartedAt(null);
    setBase(0);
    setDone(false);
    Speech.stop();
    deactivateKeepAwake(KEEP_AWAKE_TAG);
  };

  const save = async () => {
    const minutes = Math.round((total - 10) / 6) / 10;
    let sets: NewWorkoutSet[];
    if (cfg.mode === 'circuit') {
      const ex = cfg.exercises.filter((e) => e.trim());
      sets = ex.map((name) => ({
        exercise_name: name,
        set_number: 1,
        reps: null,
        weight_kg: null,
        distance_km: null,
        duration_minutes: Math.round(((cfg.work * cfg.rounds) / 60) * 10) / 10,
      }));
    } else {
      sets = [{ exercise_name: sessionTitle(cfg), set_number: 1, reps: null, weight_kg: null, distance_km: null, duration_minutes: minutes }];
    }
    const st = await getSettings();
    await saveWorkout(
      {
        title: sessionTitle(cfg),
        category: 'Hybride',
        date: todayISO(),
        notes: 'Minuteur d’intervalles',
        calories: Math.round(estimateWorkoutKcal(sets, { weightKg: st.body_weight_kg, restSec: st.rest_seconds })),
      },
      sets
    );
    Alert.alert('Séance enregistrée', `« ${sessionTitle(cfg)} » est dans ton historique.`);
    reset();
  };

  const step = (label: string, value: number, unit: string, onChange: (v: number) => void, delta: number, min: number, max: number) => (
    <View style={styles.stepper} key={label}>
      <Text style={[styles.muted, styles.flex]}>{label}</Text>
      <Pressable onPress={() => onChange(Math.max(min, value - delta))} hitSlop={8} style={styles.stepBtn} accessibilityLabel={`${label} moins`}>
        <Ionicons name="remove" size={18} color={colors.accent} />
      </Pressable>
      <Text style={styles.stepVal}>
        {value} {unit}
      </Text>
      <Pressable onPress={() => onChange(Math.min(max, value + delta))} hitSlop={8} style={styles.stepBtn} accessibilityLabel={`${label} plus`}>
        <Ionicons name="add" size={18} color={colors.accent} />
      </Pressable>
    </View>
  );

  const bg = phase?.kind === 'work' ? colors.success : phase?.kind === 'rest' ? colors.warning : colors.cardAlt;

  return (
    <Screen title="Intervalles" subtitle="Tabata, EMOM, AMRAP, circuit">
      <Pressable onPress={() => navigation.navigate('Workouts')} style={styles.back} accessibilityLabel="Retour aux séances">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Séances</Text>
      </Pressable>

      {active || done ? (
        <View style={[styles.big, { backgroundColor: done ? colors.accent : bg }]}>
          <Text style={styles.bigRound}>{done ? sessionTitle(cfg) : phase?.round}</Text>
          <Text style={styles.bigLabel}>{done ? 'Terminé 🎉' : phase?.label}</Text>
          <Text style={styles.bigClock}>{done ? formatClock(Math.round(total - 10)) : formatClock(remaining)}</Text>
          {!done ? (
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${Math.min(100, (elapsed / total) * 100)}%` }]} />
            </View>
          ) : null}
          {!done && pos && pos.index + 1 < phases.length ? (
            <Text style={styles.bigNext}>Ensuite : {phases[pos.index + 1].label}</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.row}>
        {done ? (
          <>
            <Button label="Recommencer" variant="secondary" onPress={reset} style={styles.flex} />
            <Button label="Enregistrer la séance" onPress={() => save().catch((e) => Alert.alert('Erreur', String(e)))} style={styles.flex} />
          </>
        ) : running ? (
          <>
            <Button label="Pause" variant="secondary" onPress={pause} style={styles.flex} />
            <Button label="Arrêter" variant="danger" onPress={reset} style={styles.flex} />
          </>
        ) : (
          <>
            {active ? <Button label="Arrêter" variant="ghost" onPress={reset} style={styles.flex} /> : null}
            <Button label={active ? 'Reprendre' : `Démarrer · ${formatClock(total)}`} onPress={start} style={styles.flex} />
          </>
        )}
      </View>

      {!active && !done ? (
        <>
          <SectionTitle>Réglages</SectionTitle>
          <Card>
            <View style={styles.chips}>
              {MODES.map((m) => (
                <Chip key={m.id} label={m.label} selected={cfg.mode === m.id} onPress={() => update({ mode: m.id })} />
              ))}
            </View>
            <Text style={styles.small}>{MODES.find((m) => m.id === cfg.mode)?.help}</Text>
            {cfg.mode === 'tabata' || cfg.mode === 'circuit'
              ? [
                  step('Effort', cfg.work, 's', (work) => update({ work }), 5, 5, 300),
                  step('Repos', cfg.rest, 's', (rest) => update({ rest }), 5, 0, 300),
                  step('Tours', cfg.rounds, '', (rounds) => update({ rounds }), 1, 1, 30),
                ]
              : null}
            {cfg.mode === 'circuit' ? step('Repos entre tours', cfg.roundRest, 's', (roundRest) => update({ roundRest }), 15, 0, 600) : null}
            {cfg.mode === 'emom' ? step('Minutes', cfg.rounds, 'min', (rounds) => update({ rounds }), 1, 1, 60) : null}
            {cfg.mode === 'amrap' ? step('Durée', cfg.minutes, 'min', (minutes) => update({ minutes }), 1, 1, 60) : null}
            {cfg.mode === 'circuit' ? (
              <Field
                label="Exercices (un par ligne)"
                value={exText}
                onChangeText={setExText}
                onEndEditing={() => update({ exercises: exText.split('\n').map((x) => x.trim()).filter(Boolean) })}
                multiline
                style={styles.exInput}
                containerStyle={styles.mt}
              />
            ) : null}
            <View style={[styles.stepper, styles.mt]}>
              <Text style={[styles.muted, styles.flex]}>Annonces vocales</Text>
              <Switch value={voice} onValueChange={setVoice} trackColor={{ true: colors.accent, false: colors.border }} />
            </View>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  flex: { flex: 1 },
  mt: { marginTop: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  muted: { color: colors.textMuted, fontSize: 14 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 6 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing.sm },
  stepBtn: { backgroundColor: colors.cardAlt, borderRadius: radius.pill, padding: 6 },
  stepVal: { color: colors.text, fontSize: 16, fontWeight: '800', minWidth: 64, textAlign: 'center' },
  exInput: { minHeight: 100, textAlignVertical: 'top' },
  big: { borderRadius: radius.lg, padding: spacing.lg, alignItems: 'center', marginBottom: spacing.md },
  bigRound: { color: '#0B0D12', fontSize: 15, fontWeight: '700', opacity: 0.8 },
  bigLabel: { color: '#0B0D12', fontSize: 26, fontWeight: '800', marginTop: 4, textAlign: 'center' },
  bigClock: { color: '#0B0D12', fontSize: 84, fontWeight: '900', fontVariant: ['tabular-nums'] },
  bigNext: { color: '#0B0D12', fontSize: 14, fontWeight: '600', marginTop: spacing.sm, opacity: 0.8 },
  bar: { alignSelf: 'stretch', height: 8, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.15)', overflow: 'hidden', marginTop: spacing.sm },
  barFill: { height: 8, backgroundColor: 'rgba(0,0,0,0.45)' },
});
