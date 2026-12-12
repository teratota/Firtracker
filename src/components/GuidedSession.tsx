import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import BodyMap from './BodyMap';
import ExerciseAnimation from './ExerciseAnimation';
import ExerciseGuideSheet from './ExerciseGuideSheet';
import MascotView from './MascotView';
import MusclesSummary from './MusclesSummary';
import { Button } from './ui';
import { FormCheckPlayer } from './FormCheckPlayer';
import { cancelAnalysis, liveAvailable, poseAvailable } from '../../modules/pose-analysis';
import LiveFormCheck from './LiveFormCheck';
import { Analysis, EXERCISES, formExerciseFor } from '../form/analysis';
import { recordAndAnalyze } from '../form/run';
import { saveFormCheck } from '../form/store';
import { todayISO } from '../utils/format';
import { findExercise } from '../data/exercises';
import { exerciseLevels } from '../data/muscles';
import { currentMascot } from '../mascots';
import { useCompact } from '../hooks/useCompact';
import { colors, radius, spacing } from '../theme';

export interface GuidedSet {
  key: string;
  exercise_name: string;
  reps: string;
  weight: string;
  dist: string;
  min: string;
}

interface Props {
  visible: boolean;
  title: string;
  sets: GuidedSet[];
  restSec: number;
  /** Fin de séance : séries réellement faites (valeurs ajustées pendant la séance). */
  onFinish: (done: GuidedSet[], durationMin: number) => void;
  onClose: () => void;
}

type Phase = 'work' | 'rest' | 'done';

const num = (v: string) => Number(String(v).replace(',', '.')) || 0;
const fmt = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');

function KeepAwake() {
  useKeepAwake();
  return null;
}

/** Séance guidée : l'appli enchaîne les séries, lance le repos et accompagne exercice par exercice. */
export default function GuidedSession({ visible, title, sets, restSec, onFinish, onClose }: Props) {
  const [plan, setPlan] = useState<GuidedSet[]>([]);
  const [idx, setIdx] = useState(0);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [phase, setPhase] = useState<Phase>('work');
  const compact = useCompact();
  const [restLeft, setRestLeft] = useState(0);
  const [guide, setGuide] = useState<string | null>(null);
  const startedAt = useRef(Date.now());
  // Analyse de technique de la série en cours (vidéo filmée pendant la séance).
  const [form, setForm] = useState<{ progress: number; analysis: Analysis | null } | null>(null);
  const [formScores, setFormScores] = useState<Record<string, number>>({});
  // Analyse en direct (caméra) de la série en cours.
  const [liveOpen, setLiveOpen] = useState(false);
  const { width: winW, height: winH } = useWindowDimensions();

  useEffect(() => {
    if (!visible) return;
    setPlan(sets.filter((s) => s.exercise_name.trim()).map((s) => ({ ...s })));
    setIdx(0);
    setDone(new Set());
    setPhase('work');
    setFormScores({});
    startedAt.current = Date.now();
  }, [visible, sets]);

  // Compte à rebours du repos.
  useEffect(() => {
    if (phase !== 'rest') return;
    if (restLeft <= 0) {
      Vibration.vibrate([0, 250, 120, 250]);
      setPhase('work');
      return;
    }
    const t = setTimeout(() => setRestLeft((r) => r - 1), 1000);
    return () => clearTimeout(t);
  }, [phase, restLeft]);

  const quit = () =>
    Alert.alert('Quitter la séance ?', 'Ta progression dans cette séance sera perdue.', [
      { text: 'Continuer', style: 'cancel' },
      { text: 'Quitter', style: 'destructive', onPress: onClose },
    ]);

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phase === 'done') onClose();
      else quit();
      return true;
    });
    return () => sub.remove();
  });

  // Exercices (blocs consécutifs d'un même nom).
  const blocks = useMemo(() => {
    const out: { name: string; start: number; end: number }[] = [];
    plan.forEach((s, i) => {
      const last = out[out.length - 1];
      if (last && last.name.toLowerCase() === s.exercise_name.trim().toLowerCase()) last.end = i;
      else out.push({ name: s.exercise_name.trim(), start: i, end: i });
    });
    return out;
  }, [plan]);

  if (!visible) return null;
  const cur = plan[idx];
  const bi = blocks.findIndex((b) => idx >= b.start && idx <= b.end);
  const block = blocks[bi];
  const def = cur ? findExercise(cur.exercise_name) : undefined;
  const timed = !!def?.timed || (!!cur && !cur.reps && !!cur.min);
  const nextIdx = plan.findIndex((s, i) => i > idx && !done.has(s.key));
  const next = nextIdx >= 0 ? plan[nextIdx] : null;
  const progress = plan.length ? done.size / plan.length : 0;

  const edit = (field: 'reps' | 'weight' | 'min', delta: number) => {
    setPlan((p) =>
      p.map((s, i) => {
        if (i < idx || s.exercise_name !== cur.exercise_name) return s; // applique à la série en cours et aux suivantes
        const v = Math.max(0, num(s[field]) + delta);
        return { ...s, [field]: v ? fmt(v) : '' };
      })
    );
  };

  const finishSet = () => {
    const d = new Set(done);
    d.add(cur.key);
    setDone(d);
    if (nextIdx < 0) {
      setPhase('done');
      return;
    }
    setIdx(nextIdx);
    if (restSec > 0) {
      setRestLeft(plan[nextIdx].exercise_name === cur.exercise_name ? restSec : Math.max(restSec, 90));
      setPhase('rest');
    }
  };

  const skipExercise = () => {
    const after = plan.findIndex((s, i) => i > block.end && !done.has(s.key));
    if (after < 0) setPhase('done');
    else {
      setIdx(after);
      setPhase('work');
    }
  };

  const formEx = cur ? formExerciseFor(cur.exercise_name) : null;

  const filmSet = async () => {
    if (!formEx || !cur) return;
    const key = cur.key;
    try {
      const a = await recordAndAnalyze(
        'camera',
        formEx,
        () => setForm({ progress: 0, analysis: null }),
        (d, t) => setForm({ progress: d / Math.max(1, t), analysis: null })
      );
      if (!a) return;
      setForm({ progress: 1, analysis: a });
      if (a.reps.length) {
        saveFormCheck(a, todayISO());
        setFormScores((m) => ({ ...m, [key]: a.averageScore }));
      } else {
        Alert.alert('Aucune répétition repérée', `Filme bien de profil, le corps entier dans le cadre (${EXERCISES[formEx].label}).`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setForm(null);
      if (!/annul/i.test(msg)) Alert.alert('Analyse impossible', msg);
    }
  };

  /** Fin de l'analyse en direct : même résultat qu'une vidéo filmée (relecture avec squelette, sans image). */
  const liveDone = (a: Analysis | null) => {
    setLiveOpen(false);
    if (!cur || !formEx) return;
    if (!a || !a.reps.length) {
      Alert.alert('Aucune répétition repérée', `Place-toi bien dans le cadre, le corps entier visible (${EXERCISES[formEx].label}).`);
      return;
    }
    saveFormCheck(a, todayISO());
    setFormScores((m) => ({ ...m, [cur.key]: a.averageScore }));
    setForm({ progress: 1, analysis: a });
  };

  /** Reporte le nombre de répétitions détectées dans la série en cours. */
  const applyReps = (n: number) => setPlan((p) => p.map((s, i) => (i === idx ? { ...s, reps: String(n) } : s)));

  const doneSets = plan.filter((s) => done.has(s.key));
  const minutes = Math.max(1, Math.round((Date.now() - startedAt.current) / 60000));

  return (
    <Modal visible animationType="slide" onRequestClose={phase === 'done' ? onClose : quit}>
      <KeepAwake />
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={phase === 'done' ? onClose : quit} hitSlop={12} accessibilityLabel="Quitter la séance">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.headTitle} numberOfLines={1}>
            {title || 'Séance'}
          </Text>
          <Text style={styles.headCount}>
            {done.size}/{plan.length}
          </Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${progress * 100}%` }]} />
        </View>

        {phase === 'done' ? (
          <ScrollView contentContainerStyle={styles.body}>
            <View style={styles.center}>
              <MascotView mascot={currentMascot()} mood="joie" color={colors.accent} size={150} />
              <Text style={styles.bigTitle}>Séance terminée !</Text>
              <Text style={styles.sub}>
                {doneSets.length} série{doneSets.length > 1 ? 's' : ''} · {minutes} min
              </Text>
            </View>
            <MusclesSummary names={doneSets.map((s) => s.exercise_name)} />
            <Button label="Enregistrer la séance" variant="success" onPress={() => onFinish(doneSets, minutes)} />
            <Button label="Quitter sans enregistrer" variant="ghost" onPress={onClose} style={{ marginTop: spacing.sm }} />
          </ScrollView>
        ) : phase === 'rest' ? (
          <View style={styles.restWrap}>
            <Text style={styles.restLabel}>Repos</Text>
            <Text style={[styles.restTime, compact && { fontSize: 52 }]}>
              {Math.floor(restLeft / 60)}:{String(restLeft % 60).padStart(2, '0')}
            </Text>
            <View style={styles.restBtns}>
              <Button label="+30 s" variant="secondary" small onPress={() => setRestLeft((r) => r + 30)} />
              <Button label="Passer le repos" small onPress={() => setPhase('work')} style={{ marginLeft: spacing.sm }} />
            </View>
            {cur && !compact ? <ExerciseAnimation name={cur.exercise_name} height={170} style={styles.restAnim} /> : null}
            {cur ? (
              <Text style={styles.nextUp}>
                Ensuite : {cur.exercise_name} · série {idx - block.start + 1}/{block.end - block.start + 1}
                {timed ? ` · ${cur.min || '?'} min` : ` · ${cur.reps || '?'} reps${cur.weight ? ` × ${cur.weight} kg` : ''}`}
              </Text>
            ) : null}
          </View>
        ) : cur ? (
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.exCount}>
              Exercice {bi + 1}/{blocks.length}
            </Text>
            <Text style={[styles.exName, compact && { fontSize: 20 }]}>{cur.exercise_name}</Text>
            <ExerciseAnimation name={cur.exercise_name} height={compact ? 120 : 210} style={styles.anim} credit={!compact} />
            <View style={styles.mapRow}>
              {compact ? null : <BodyMap levels={exerciseLevels(cur.exercise_name)} width={150} />}
              <Pressable
                onPress={() => setGuide(cur.exercise_name)}
                accessibilityLabel="Voir le tuto"
                style={styles.tutoBtn}
              >
                <Ionicons name="play-circle" size={28} color={colors.accent} />
                <Text style={styles.tutoText}>Tuto</Text>
              </Pressable>
            </View>

            <View style={styles.setCard}>
              <Text style={styles.setLabel}>
                Série {idx - block.start + 1} / {block.end - block.start + 1}
              </Text>
              {timed ? (
                <Stepper label="minutes" value={cur.min} onMinus={() => edit('min', -0.5)} onPlus={() => edit('min', 0.5)} />
              ) : (
                <>
                  <Stepper label="répétitions" value={cur.reps} onMinus={() => edit('reps', -1)} onPlus={() => edit('reps', 1)} />
                  {def?.equipment !== 'Poids du corps' || cur.weight ? (
                    <Stepper label="kg" value={cur.weight} onMinus={() => edit('weight', -2.5)} onPlus={() => edit('weight', 2.5)} />
                  ) : null}
                </>
              )}
              <Text style={styles.hint}>Les +/- s’appliquent aussi aux séries suivantes de cet exercice.</Text>
              {formScores[cur.key] !== undefined ? (
                <Text style={styles.formScore}>🎥 Technique de cette série : {formScores[cur.key]}/100</Text>
              ) : null}
            </View>

            {formEx && liveAvailable && !timed ? (
              <Button
                label="📡  Analyse en direct (compteur + conseils)"
                variant="secondary"
                small
                onPress={() => setLiveOpen(true)}
                style={{ marginBottom: spacing.sm }}
              />
            ) : null}
            {formEx && poseAvailable && !timed ? (
              <Button
                label="🎥  Filmer ma série (analyse de technique)"
                variant="secondary"
                small
                onPress={filmSet}
                style={{ marginBottom: spacing.md }}
              />
            ) : null}

            <Button label="✓  Série terminée" variant="success" onPress={finishSet} />
            <View style={styles.row}>
              <Button label="Passer l’exercice" variant="ghost" small onPress={skipExercise} />
            </View>
            {next ? (
              <Text style={styles.nextUp}>
                Ensuite : {next.exercise_name === cur.exercise_name ? 'même exercice' : next.exercise_name}
              </Text>
            ) : (
              <Text style={styles.nextUp}>Dernière série 💪</Text>
            )}
          </ScrollView>
        ) : (
          <View style={styles.restWrap}>
            <Text style={styles.sub}>Ajoute des exercices pour démarrer.</Text>
          </View>
        )}
      </SafeAreaView>
      <ExerciseGuideSheet name={guide} onClose={() => setGuide(null)} />
      {formEx && cur ? (
        <LiveFormCheck
          visible={liveOpen}
          exercise={formEx}
          title={cur.exercise_name}
          target={num(cur.reps) || null}
          onClose={() => setLiveOpen(false)}
          onDone={liveDone}
        />
      ) : null}
      <Modal visible={!!form} animationType="slide" onRequestClose={() => (form?.analysis ? setForm(null) : cancelAnalysis())}>
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          <View style={styles.header}>
            <Pressable
              onPress={() => (form?.analysis ? setForm(null) : cancelAnalysis())}
              hitSlop={12}
              accessibilityLabel="Fermer l'analyse"
            >
              <Ionicons name="close" size={26} color={colors.text} />
            </Pressable>
            <Text style={styles.headTitle} numberOfLines={1}>
              Technique · {cur?.exercise_name}
            </Text>
          </View>
          {form?.analysis ? (
            <ScrollView contentContainerStyle={styles.body}>
              <FormCheckPlayer a={form.analysis} width={winW - 2 * spacing.lg} maxH={winH * 0.55} />
              {form.analysis.reps.length && cur && String(form.analysis.reps.length) !== cur.reps ? (
                <Button
                  label={`Noter ${form.analysis.reps.length} répétitions pour cette série`}
                  variant="secondary"
                  onPress={() => applyReps(form.analysis!.reps.length)}
                  style={{ marginTop: spacing.md }}
                />
              ) : null}
              <Button label="Retour à la séance" onPress={() => setForm(null)} style={{ marginTop: spacing.sm }} />
            </ScrollView>
          ) : (
            <View style={styles.restWrap}>
              <ActivityIndicator color={colors.accent} size="large" />
              <Text style={styles.sub}>Analyse sur le téléphone… {Math.round((form?.progress ?? 0) * 100)} %</Text>
              <Button label="Annuler" variant="ghost" small onPress={cancelAnalysis} style={{ marginTop: spacing.md }} />
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </Modal>
  );
}

function Stepper({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={styles.stepper}>
      <Pressable onPress={onMinus} accessibilityLabel={`Moins de ${label}`} style={styles.stepBtn}>
        <Ionicons name="remove" size={26} color={colors.text} />
      </Pressable>
      <View style={styles.stepValue}>
        <Text style={styles.stepNum}>{value || '—'}</Text>
        <Text style={styles.stepUnit}>{label}</Text>
      </View>
      <Pressable onPress={onPlus} accessibilityLabel={`Plus de ${label}`} style={styles.stepBtn}>
        <Ionicons name="add" size={26} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md },
  headTitle: { color: colors.text, fontSize: 16, fontWeight: '800', flex: 1 },
  headCount: { color: colors.textMuted, fontWeight: '800' },
  track: { height: 6, backgroundColor: colors.cardAlt, marginHorizontal: spacing.lg, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.success },
  body: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  center: { alignItems: 'center', marginBottom: spacing.md },
  bigTitle: { color: colors.text, fontSize: 26, fontWeight: '900', marginTop: spacing.sm },
  sub: { color: colors.textMuted, fontSize: 15, marginTop: 4, textAlign: 'center' },
  exCount: { color: colors.accent, fontWeight: '800', fontSize: 13, textTransform: 'uppercase' },
  exName: { color: colors.text, fontSize: 28, fontWeight: '900', marginTop: 2 },
  anim: { marginTop: spacing.md },
  restAnim: { alignSelf: 'stretch', marginTop: spacing.lg },
  mapRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: spacing.sm },
  tutoBtn: { alignItems: 'center', marginLeft: spacing.md, backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md },
  tutoText: { color: colors.accent, fontWeight: '800', fontSize: 12, marginTop: 2 },
  setCard: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.md },
  setLabel: { color: colors.textMuted, fontWeight: '800', fontSize: 14, marginBottom: spacing.sm, textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: 6 },
  stepBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.cardAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: { minWidth: 130, alignItems: 'center' },
  stepNum: { color: colors.text, fontSize: 44, fontWeight: '900' },
  stepUnit: { color: colors.textMuted, fontSize: 13, marginTop: -4 },
  hint: { color: colors.textDim, fontSize: 11, textAlign: 'center', marginTop: spacing.sm },
  row: { alignItems: 'center', marginTop: spacing.sm },
  formScore: { color: colors.accent, fontWeight: '800', textAlign: 'center', marginTop: spacing.sm },
  nextUp: { color: colors.textMuted, textAlign: 'center', marginTop: spacing.md, fontSize: 14 },
  restWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  restLabel: { color: colors.textMuted, fontSize: 18, fontWeight: '700', marginTop: spacing.md },
  restTime: { color: colors.text, fontSize: 84, fontWeight: '900', fontVariant: ['tabular-nums'] },
  restBtns: { flexDirection: 'row', marginTop: spacing.md },
});
