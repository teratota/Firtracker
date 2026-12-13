import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';
import Svg, { Circle } from 'react-native-svg';
import { fitRect, PoseCamera } from '../../modules/pose-analysis';
import type { PoseEvent } from '../../modules/pose-analysis';
import { Analysis, EXERCISES, ExerciseId, JOINTS, landmarkIndex, liveValues, RepResult, Status, statusColor } from '../form/analysis';
import type { Side } from '../form/analysis';
import type { VoiceCommand } from '../form/voice';
import { useVoiceCommands } from '../hooks/useVoiceCommands';
import { PoseSkeleton } from './PoseSkeleton';
import { LiveTracker, repSpeech } from '../form/live';
import { readBodyProfile } from '../body/body';
import { Button } from './ui';
import { colors, radius, spacing } from '../theme';

const LIME = '#a3e635';

interface Props {
  visible: boolean;
  exercise: ExerciseId;
  title: string;
  /** Répétitions prévues pour la série (annonce « plus qu'une », « objectif atteint »). */
  target: number | null;
  onClose: () => void;
  /** Fin de série : analyse complète (null si personne n'a été vu correctement). */
  onDone: (a: Analysis | null) => void;
}

type Step = 'setup' | 'countdown' | 'running' | 'paused';

function KeepAwake() {
  useKeepAwake();
  return null;
}

const say = (text: string, voice: boolean) => {
  if (!voice) return;
  Speech.stop();
  Speech.speak(text, { language: 'fr-FR', rate: 1.08 });
};

/** Analyse de technique en direct : caméra, squelette superposé, compteur de répétitions et conseils à la voix. */
export default function LiveFormCheck({ visible, exercise, title, target, onClose, onDone }: Props) {
  const def = EXERCISES[exercise];
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [granted, setGranted] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<Step>('setup');
  const [count, setCount] = useState(3);
  const [voice, setVoice] = useState(true);
  // Commandes vocales : « go », « pause », « reprends », « stop ».
  const [listen, setListen] = useState(true);
  const [layout, setLayout] = useState({ w: 1, h: 1 });
  const [, setTick] = useState(0);
  const [reps, setReps] = useState<RepResult[]>([]);
  const tracker = useRef<LiveTracker | null>(null);
  const heightCm = useRef<number | null>(null);
  const lastPose = useRef<PoseEvent | null>(null);
  const lastDraw = useRef(0);
  const stepRef = useRef<Step>('setup');
  stepRef.current = step;
  const voiceRef = useRef(voice);
  voiceRef.current = voice;

  useEffect(() => {
    if (!visible) return;
    setStep('setup');
    setReps([]);
    setError(null);
    tracker.current = null;
    lastPose.current = null;
    ImagePicker.requestCameraPermissionsAsync().then((p) => setGranted(p.granted));
    readBodyProfile().then((b) => (heightCm.current = b.heightCm));
    return () => {
      Speech.stop();
    };
  }, [visible]);

  // Compte à rebours avant la série : les mouvements de mise en place ne sont pas comptés.
  useEffect(() => {
    if (step !== 'countdown') return;
    if (count <= 0) {
      tracker.current = new LiveTracker(exercise, heightCm.current);
      setReps([]);
      setStep('running');
      say("C'est parti", voiceRef.current);
      return;
    }
    say(String(count), voiceRef.current);
    const t = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [step, count, exercise]);

  const onPose = (e: PoseEvent) => {
    lastPose.current = e;
    const tr = tracker.current;
    if (stepRef.current === 'running' && tr) {
      tr.push(e.t, e.width, e.height, e.points);
      const fresh = tr.update(250);
      if (fresh.length) {
        const all = tr.last ? tr.last.reps.slice(0, tr.announced) : [];
        setReps(all);
        const r = fresh[fresh.length - 1];
        Vibration.vibrate(r.cue.status === 'ok' ? 40 : [0, 60, 80, 60]);
        say(repSpeech(r, target), voiceRef.current);
      }
    }
    // Redessine au plus ~20 fois par seconde (l'horloge repart de 0 quand la caméra redémarre).
    if (e.t < lastDraw.current) lastDraw.current = -Infinity;
    if (e.t - lastDraw.current >= 45) {
      lastDraw.current = e.t;
      setTick((x) => x + 1);
    }
  };

  const command = (c: VoiceCommand) => {
    const st = stepRef.current;
    if ((c === 'start' || c === 'resume') && st === 'setup') {
      setCount(3);
      setStep('countdown');
    } else if ((c === 'start' || c === 'resume') && st === 'paused') {
      setStep('running');
      say('On reprend', voiceRef.current);
    } else if (c === 'pause' && st === 'running') {
      setStep('paused');
      say('Pause', voiceRef.current);
    } else if (c === 'stop' && (st === 'running' || st === 'paused')) {
      finish();
    } else if (c === 'stop' && st === 'countdown') {
      setStep('setup');
    }
  };
  const voiceState = useVoiceCommands(visible && listen && !!granted, command);

  const finish = () => {
    Speech.stop();
    const a = tracker.current?.finish() ?? null;
    tracker.current = null;
    setStep('setup');
    onDone(a);
  };

  const pose = lastPose.current;
  // Personne visible : épaules et hanches détectées (le squelette complet est dessiné dès la préparation).
  const seen = !!pose && pose.points.length >= 33 * 4 && [11, 12, 23, 24].some((i) => pose.points[i * 4 + 3] >= 0.5);
  const fit = pose ? fitRect(pose.width, pose.height, layout.w, layout.h) : { k: 1, x: 0, y: 0 };

  const lastRep = reps[reps.length - 1] ?? null;
  const BAR = () => landmarkIndex(def.bar, lastRep?.side ?? tracker.current?.last?.side ?? 'left');
  const repSide: Side | null = lastRep?.side ?? tracker.current?.last?.side ?? null;
  const pointColor = (i: number): string | null => {
    for (const j of JOINTS) {
      const hit = repSide ? landmarkIndex(j, repSide) === i : landmarkIndex(j, 'left') === i || landmarkIndex(j, 'right') === i;
      if (hit) {
        const st = jointStatus(j);
        return st ? statusColor(st) : null;
      }
    }
    return null;
  };
  const jointStatus = (j: string): Status | null => {
    if (!lastRep) return null;
    const bad = lastRep.checks.filter((c) => c.joint === j && c.status !== 'ok');
    if (!bad.length) return null;
    return bad.some((c) => c.status === 'bad') ? 'bad' : 'warn';
  };
  const a = tracker.current?.last ?? null;
  const live = (() => {
    if (!a || !a.frames.length) return [];
    const i = a.frames.length - 1;
    const rep = a.reps[a.reps.length - 1];
    return liveValues(a, i, rep && rep.start <= i ? rep.start : 0).slice(0, 4);
  })();
  const average = reps.length ? Math.round(reps.reduce((s, r) => s + r.score, 0) / reps.length) : null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={step === 'running' || step === 'paused' ? finish : onClose}>
      <KeepAwake />
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={step === 'running' || step === 'paused' ? finish : onClose} hitSlop={12} accessibilityLabel="Fermer l'analyse en direct">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.headTitle} numberOfLines={1}>
            En direct · {title}
          </Text>
          <Pressable onPress={() => setVoice(!voice)} hitSlop={12} accessibilityLabel={voice ? 'Couper la voix' : 'Activer la voix'}>
            <Ionicons name={voice ? 'volume-high' : 'volume-mute'} size={24} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={() => setFacing(facing === 'front' ? 'back' : 'front')}
            hitSlop={12}
            accessibilityLabel="Changer de caméra"
            disabled={step === 'running'}
            style={{ opacity: step === 'running' ? 0.4 : 1 }}
          >
            <Ionicons name="camera-reverse" size={26} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.camWrap} onLayout={(e) => setLayout({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {visible && granted ? (
            <PoseCamera facing={facing} style={StyleSheet.absoluteFill} onPose={onPose} onError={setError} />
          ) : null}
          {seen && pose ? (
            <Svg width={layout.w} height={layout.h} style={StyleSheet.absoluteFill} pointerEvents="none">
              <PoseSkeleton points={pose.points} k={fit.k} ox={fit.x} oy={fit.y} side={repSide} colorOf={pointColor} />
              {pose.points[BAR() * 4 + 3] >= 0.4 ? (
                <Circle cx={fit.x + pose.points[BAR() * 4] * fit.k} cy={fit.y + pose.points[BAR() * 4 + 1] * fit.k} r={11} fill="none" stroke="#22d3ee" strokeWidth={3} />
              ) : null}
            </Svg>
          ) : null}

          {/* Compteur et score */}
          <View style={styles.topOverlay} pointerEvents="none">
            <View style={styles.counter}>
              <Text style={styles.countNum}>{reps.length}</Text>
              <Text style={styles.countUnit}>{target ? `/ ${target} rép.` : 'rép.'}</Text>
            </View>
            {lastRep ? (
              <View style={styles.counter}>
                <Text style={[styles.countNum, { color: lastRep.score >= 90 ? LIME : lastRep.score >= 75 ? '#f59e0b' : '#f43f5e' }]}>{lastRep.score}</Text>
                <Text style={styles.countUnit}>dernière /100</Text>
              </View>
            ) : null}
          </View>

          {step === 'paused' ? (
            <View style={styles.center} pointerEvents="none">
              <Text style={styles.bigCount}>II</Text>
              <Text style={styles.msg}>En pause · dis « reprends » ou touche Reprendre</Text>
            </View>
          ) : null}
          {step === 'countdown' ? (
            <View style={styles.center} pointerEvents="none">
              <Text style={styles.bigCount}>{count > 0 ? count : 'Go'}</Text>
            </View>
          ) : null}
          {granted === false ? (
            <View style={styles.center}>
              <Text style={styles.msg}>Autorise l'accès à l'appareil photo pour l'analyse en direct.</Text>
            </View>
          ) : error ? (
            <View style={styles.center}>
              <Text style={styles.msg}>Caméra indisponible : {error}</Text>
            </View>
          ) : null}

          {lastRep && step === 'running' ? (
            <View style={[styles.cue, { backgroundColor: statusColor(lastRep.cue.status) }]} pointerEvents="none">
              <Text style={styles.cueText}>
                Rép. {lastRep.index + 1} : {lastRep.cue.text}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.bottom}>
          {step === 'setup' ? (
            <>
              <Text style={styles.hint}>
                {def.hint} De face ou de profil, téléphone à 2–3 m.{' '}
                {seen ? '✅ Corps détecté.' : pose ? '… Personne détectée pour l’instant.' : ''}
              </Text>
              <VoiceHint state={voiceState} listen={listen} onToggle={() => setListen(!listen)} />
              <Button
                label="▶  Démarrer la série"
                variant="success"
                disabled={!granted || !!error}
                onPress={() => {
                  setCount(3);
                  setStep('countdown');
                }}
              />
            </>
          ) : step === 'running' ? (
            <>
              <View style={styles.liveRow}>
                {live.map((l) => (
                  <View key={l.label} style={styles.liveItem}>
                    <Text style={styles.liveVal}>{l.value}</Text>
                    <Text style={styles.liveLabel} numberOfLines={1}>
                      {l.label}
                    </Text>
                  </View>
                ))}
              </View>
              {average !== null ? <Text style={styles.hint}>Moyenne de la série : {average}/100</Text> : null}
              <View style={styles.btnRow}>
                <Button label="❚❚  Pause" variant="secondary" onPress={() => command('pause')} style={styles.flex} />
                <Button label="■  Terminer" onPress={finish} style={styles.flex} />
              </View>
            </>
          ) : step === 'paused' ? (
            <>
              <View style={styles.btnRow}>
                <Button label="▶  Reprendre" variant="success" onPress={() => command('resume')} style={styles.flex} />
                <Button label="■  Terminer" onPress={finish} style={styles.flex} />
              </View>
            </>
          ) : (
            <Button label="Annuler" variant="ghost" onPress={() => setStep('setup')} />
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md, backgroundColor: colors.background },
  headTitle: { color: colors.text, fontSize: 16, fontWeight: '800', flex: 1 },
  camWrap: { flex: 1, backgroundColor: '#000', overflow: 'hidden' },
  topOverlay: { position: 'absolute', top: spacing.md, left: spacing.md, right: spacing.md, flexDirection: 'row', justifyContent: 'space-between' },
  counter: { backgroundColor: 'rgba(15,23,42,0.75)', borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, alignItems: 'center' },
  countNum: { color: '#fff', fontSize: 44, fontWeight: '900', fontVariant: ['tabular-nums'] },
  countUnit: { color: '#cbd5e1', fontSize: 12, fontWeight: '700', marginTop: -4 },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  bigCount: { color: '#fff', fontSize: 120, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 12 },
  msg: { color: '#fff', fontSize: 16, textAlign: 'center', backgroundColor: 'rgba(15,23,42,0.8)', padding: spacing.md, borderRadius: radius.md },
  cue: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.md, borderRadius: radius.md, padding: spacing.md },
  cueText: { color: '#0f172a', fontWeight: '800', fontSize: 16 },
  bottom: { backgroundColor: colors.background, padding: spacing.lg, gap: spacing.sm },
  hint: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  liveRow: { flexDirection: 'row', justifyContent: 'space-around' },
  btnRow: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  voiceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  liveItem: { alignItems: 'center', flex: 1 },
  liveVal: { color: colors.text, fontSize: 18, fontWeight: '800' },
  liveLabel: { color: colors.textDim, fontSize: 11 },
});

function VoiceHint({ state, listen, onToggle }: { state: 'off' | 'listening' | 'denied' | 'unavailable'; listen: boolean; onToggle: () => void }) {
  const text = !listen
    ? 'Commandes vocales coupées'
    : state === 'listening'
      ? 'Dis « go » pour démarrer, « pause », « reprends » ou « stop »'
      : state === 'denied'
        ? 'Autorise le micro pour les commandes vocales'
        : state === 'unavailable'
          ? 'Commandes vocales indisponibles sur ce téléphone'
          : 'Commandes vocales…';
  return (
    <Pressable onPress={onToggle} style={styles.voiceRow} accessibilityLabel={listen ? 'Couper les commandes vocales' : 'Activer les commandes vocales'}>
      <Ionicons name={listen && state === 'listening' ? 'mic' : 'mic-off'} size={16} color={listen && state === 'listening' ? LIME : colors.textDim} />
      <Text style={styles.hint}>{text}</Text>
    </Pressable>
  );
}
