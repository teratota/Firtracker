import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useKeepAwake } from 'expo-keep-awake';
import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';
import Svg from 'react-native-svg';
import { fitRect, liveAvailable, PoseCamera } from '../../modules/pose-analysis';
import type { PoseEvent } from '../../modules/pose-analysis';
import { BoxingConfig, BoxingPlan, buildPlan, currentCall, LEVELS, plannedStrikes, segmentAt, speakSeconds, STRIKES, strikeLabel, themeLabel } from '../boxing/boxing';
import { GuardTracker, guardSpeech } from '../boxing/guard';
import type { VoiceCommand } from '../form/voice';
import { useVoiceCommands } from '../hooks/useVoiceCommands';
import { PoseSkeleton } from './PoseSkeleton';
import { Button } from './ui';
import { colors, radius, spacing } from '../theme';
import { formatClock } from '../utils/format';

export interface BoxingResult {
  /** Secondes réellement boxées (rounds seulement). */
  workSec: number;
  roundsDone: number;
  strikesCalled: number;
  /** Coups détectés par la caméra (null si caméra coupée). */
  hits: number | null;
  guardPct: number | null;
  completed: boolean;
}

interface Props {
  visible: boolean;
  config: BoxingConfig;
  voice: boolean;
  /** Commandes vocales « pause », « reprends », « stop ». */
  listen: boolean;
  /** Caméra : garde et coups détectés. */
  camera: boolean;
  onClose: () => void;
  onDone: (r: BoxingResult) => void;
}

const LIME = '#a3e635';
const RED = '#f43f5e';

function KeepAwake() {
  useKeepAwake();
  return null;
}

/** Séance au sac : chrono des rounds, consignes de frappe à la voix et à l'écran, garde vérifiée à la caméra. */
export default function BoxingSession({ visible, config, voice: voiceProp, listen, camera, onClose, onDone }: Props) {
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  const plan: BoxingPlan = useMemo(() => buildPlan(config, seed), [config, seed]);
  const [voice, setVoice] = useState(voiceProp);
  const [base, setBase] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [granted, setGranted] = useState<boolean | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [layout, setLayout] = useState({ w: 1, h: 1 });
  const [guardAlert, setGuardAlert] = useState(0);
  const [, setTick] = useState(0);
  const next = useRef(0);
  const lastSpoke = useRef({ at: 0, len: 0 });
  const guard = useRef(new GuardTracker());
  const lastPose = useRef<PoseEvent | null>(null);
  const lastDraw = useRef(0);
  const voiceRef = useRef(voice);
  voiceRef.current = voice;

  const running = startedAt !== null;
  const elapsed = Math.min(plan.total, base + (running ? (now - startedAt) / 1000 : 0));
  const pos = segmentAt(plan, elapsed);
  const seg = pos ? plan.segments[pos.index] : null;
  const finished = elapsed >= plan.total;
  const runningRef = useRef(false);
  runningRef.current = running;
  const inRoundRef = useRef(false);
  inRoundRef.current = running && seg?.kind === 'round';

  const useCam = camera && liveAvailable;

  const say = (text: string) => {
    lastSpoke.current = { at: Date.now(), len: speakSeconds(text) * 1000 };
    if (!voiceRef.current) return;
    Speech.stop();
    Speech.speak(text, { language: 'fr-FR', rate: 1.1 });
  };

  // Nouvelle séance à chaque ouverture : nouveaux enchaînements, démarrage direct.
  useEffect(() => {
    if (!visible) return;
    setSeed(Date.now() % 100000);
    setBase(0);
    next.current = 0;
    guard.current = new GuardTracker();
    lastPose.current = null;
    setVoice(voiceProp);
    setNow(Date.now());
    setStartedAt(Date.now());
    if (camera && liveAvailable) ImagePicker.requestCameraPermissionsAsync().then((p) => setGranted(p.granted));
    return () => {
      Speech.stop();
      setStartedAt(null);
    };
  }, [visible]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running]);

  // Annonces : on dit la dernière annonce échue (si l'appli a pris du retard, on saute les plus vieilles).
  useEffect(() => {
    if (!running) return;
    let due = -1;
    while (next.current < plan.calls.length && plan.calls[next.current].t <= elapsed) due = next.current++;
    if (due >= 0) {
      const c = plan.calls[due];
      if (elapsed - c.t < 2 || c.kind === 'end' || c.kind === 'round' || c.kind === 'rest') {
        say(c.say);
        if (c.kind === 'round' || c.kind === 'burst' || c.kind === 'last10') Vibration.vibrate(400);
        else if (c.kind === 'rest' || c.kind === 'end') Vibration.vibrate([0, 300, 150, 300]);
        else if (c.kind === 'countdown') Vibration.vibrate(80);
      }
      if (c.kind === 'rest' || c.kind === 'round') guard.current.resetMotion();
    }
    if (finished) {
      setStartedAt(null);
      setBase(plan.total);
    }
  }, [running, elapsed, plan, finished]);

  const onPose = (e: PoseEvent) => {
    lastPose.current = e;
    if (inRoundRef.current) {
      const ev = guard.current.push(e.t, e.points);
      if (ev.remind) {
        setGuardAlert(Date.now());
        Vibration.vibrate([0, 80, 60, 80]);
        // Pas de rappel par-dessus une consigne.
        const busy = Date.now() < lastSpoke.current.at + lastSpoke.current.len + 300;
        const upcoming = plan.calls[next.current];
        const soon = upcoming && upcoming.t - elapsedNow() < 1.8;
        if (!busy && !soon) say(guardSpeech(ev.remind));
      }
    }
    if (e.t < lastDraw.current) lastDraw.current = -Infinity;
    if (e.t - lastDraw.current >= 60) {
      lastDraw.current = e.t;
      setTick((x) => x + 1);
    }
  };
  const baseRef = useRef(base);
  baseRef.current = base;
  const startRef = useRef(startedAt);
  startRef.current = startedAt;
  const elapsedNow = () => baseRef.current + (startRef.current !== null ? (Date.now() - startRef.current) / 1000 : 0);

  const pause = () => {
    if (!runningRef.current) return;
    setBase(elapsedNow());
    setStartedAt(null);
    Speech.stop();
    say('Pause');
  };
  const resume = () => {
    if (runningRef.current || elapsedNow() >= plan.total) return;
    // On ne rattrape pas les consignes passées pendant la pause.
    const e = elapsedNow();
    while (next.current < plan.calls.length && plan.calls[next.current].t < e) next.current++;
    guard.current.resetMotion();
    setNow(Date.now());
    setStartedAt(Date.now());
    say('On y retourne');
  };

  const result = (): BoxingResult => {
    const e = elapsedNow();
    let workSec = 0;
    let roundsDone = 0;
    for (const s of plan.segments) {
      if (s.kind !== 'round') continue;
      const w = Math.max(0, Math.min(s.seconds, e - s.start));
      workSec += w;
      if (w >= s.seconds - 1) roundsDone++;
    }
    const called = plannedStrikes({ ...plan, calls: plan.calls.filter((c) => c.t <= e) });
    return {
      workSec: Math.round(workSec),
      roundsDone,
      strikesCalled: called,
      hits: useCam && guard.current.frames > 0 ? guard.current.hits : null,
      guardPct: useCam ? guard.current.guardPct : null,
      completed: e >= plan.total - 0.5,
    };
  };

  const finish = () => {
    Speech.stop();
    const r = result();
    setStartedAt(null);
    onDone(r);
  };

  const command = (c: VoiceCommand) => {
    if (c === 'pause') pause();
    else if (c === 'resume' || c === 'start') resume();
    else if (c === 'stop') finish();
  };
  const voiceState = useVoiceCommands(visible && listen && !finished, command);

  // Fin naturelle : bilan automatique.
  useEffect(() => {
    if (visible && finished) {
      const t = setTimeout(() => onDone(result()), 2500);
      return () => clearTimeout(t);
    }
  }, [visible, finished]);

  const call = currentCall(plan, elapsed);
  const callAge = call ? elapsed - call.t : 0;
  const nextRound = seg?.kind === 'rest' || seg?.kind === 'prep' ? plan.segments.find((s) => s.kind === 'round' && s.start >= seg.start + seg.seconds) : null;
  const bg = !seg ? colors.accent : seg.kind === 'round' ? (call?.kind === 'burst' || call?.kind === 'last10' ? RED : '#16a34a') : seg.kind === 'rest' ? colors.warning : '#334155';
  const remaining = pos ? Math.ceil(pos.remaining) : 0;
  const rounds = plan.segments.filter((s) => s.kind === 'round').length;
  const showAlert = Date.now() - guardAlert < 2000;

  const pose = lastPose.current;
  const seen = !!pose && pose.points.length >= 33 * 4 && [11, 12].some((i) => pose.points[i * 4 + 3] >= 0.5);
  const fit = pose ? fitRect(pose.width, pose.height, layout.w, layout.h) : { k: 1, x: 0, y: 0 };
  const low = guard.current.lowNow;
  const handColor = (i: number) => ((i === 15 || i === 17 || i === 19 || i === 21) && low.left) || ((i === 16 || i === 18 || i === 20 || i === 22) && low.right) ? RED : null;

  const header = seg ? (seg.kind === 'round' ? `Round ${seg.round}/${rounds} · ${themeLabel(seg.theme!, config.style, config.discipline)}` : seg.kind === 'rest' ? 'Repos' : 'En garde') : 'Terminé';

  const comboView = call?.combo ? (
    <View style={styles.combo}>
      {call.combo.map((s, i) => (
        <View key={i} style={[styles.strike, STRIKES[s].defense ? styles.strikeDef : STRIKES[s].kick ? styles.strikeKick : null]}>
          <Text style={styles.strikeText}>{strikeLabel(s, config.style, 'display', config.stance)}</Text>
        </View>
      ))}
    </View>
  ) : call ? (
    <Text style={styles.burst}>{call.kind === 'last10' ? 'À FOND !' : call.say.replace(/^Rafale ! /, '').replace(/, à fond !$/, '')}</Text>
  ) : null;

  const overlay = (
    <>
      <View style={styles.topBar} pointerEvents="none">
        <Text style={styles.segLabel}>{header}</Text>
        <Text style={[styles.clock, useCam ? styles.clockCam : null]}>{seg ? formatClock(remaining) : '🎉'}</Text>
        {seg?.kind === 'round' && call?.hold ? (
          <View style={styles.bar}>
            <View style={[styles.barFill, { width: `${Math.max(0, 100 - (callAge / call.hold) * 100)}%` }]} />
          </View>
        ) : null}
      </View>
      <View style={styles.middle} pointerEvents="none">
        {seg?.kind === 'round' ? (
          <View style={{ opacity: call?.combo ? Math.max(0.35, 1 - callAge / 4) : 1 }}>{comboView}</View>
        ) : nextRound ? (
          <Text style={styles.nextText}>
            Ensuite : round {nextRound.round}, {themeLabel(nextRound.theme!, config.style, config.discipline)}
          </Text>
        ) : !seg ? (
          <Text style={styles.nextText}>Bravo, séance terminée !</Text>
        ) : null}
        {!running && seg ? <Text style={styles.paused}>❚❚ En pause</Text> : null}
      </View>
      {showAlert ? (
        <View style={styles.alert} pointerEvents="none">
          <Text style={styles.alertText}>🥊 Garde haute !</Text>
        </View>
      ) : null}
      {useCam && guard.current.frames > 0 ? (
        <View style={styles.stats} pointerEvents="none">
          <View style={styles.stat}>
            <Text style={styles.statVal}>{guard.current.hits}</Text>
            <Text style={styles.statLabel}>coups (estim.)</Text>
          </View>
          <View style={styles.stat}>
            <Text style={[styles.statVal, { color: (guard.current.guardPct ?? 100) >= 80 ? LIME : '#f59e0b' }]}>{guard.current.guardPct ?? '–'} %</Text>
            <Text style={styles.statLabel}>garde haute</Text>
          </View>
        </View>
      ) : null}
    </>
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={finish}>
      <KeepAwake />
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={finish} hitSlop={12} accessibilityLabel="Terminer la séance">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.headTitle} numberOfLines={1}>
            {config.discipline === 'karate' ? 'Karaté' : config.discipline === 'kungfu' ? 'Kung-fu' : 'Sac de frappe'} · {LEVELS.find((l) => l.id === config.level)?.label}
          </Text>
          <Pressable onPress={() => setVoice(!voice)} hitSlop={12} accessibilityLabel={voice ? 'Couper la voix' : 'Activer la voix'}>
            <Ionicons name={voice ? 'volume-high' : 'volume-mute'} size={24} color={colors.text} />
          </Pressable>
          {useCam ? (
            <Pressable onPress={() => setFacing(facing === 'front' ? 'back' : 'front')} hitSlop={12} accessibilityLabel="Changer de caméra">
              <Ionicons name="camera-reverse" size={26} color={colors.text} />
            </Pressable>
          ) : null}
        </View>

        <View
          style={[styles.main, { backgroundColor: useCam ? '#000' : bg }]}
          onLayout={(e) => setLayout({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          {useCam && visible && granted ? (
            <PoseCamera facing={facing} style={StyleSheet.absoluteFill} onPose={onPose} onError={setCamError} />
          ) : null}
          {useCam && seen && pose ? (
            <Svg width={layout.w} height={layout.h} style={StyleSheet.absoluteFill} pointerEvents="none">
              <PoseSkeleton points={pose.points} k={fit.k} ox={fit.x} oy={fit.y} side={null} colorOf={handColor} />
            </Svg>
          ) : null}
          {useCam ? <View style={[styles.tint, { backgroundColor: bg }]} pointerEvents="none" /> : null}
          {overlay}
          {useCam && granted === false ? <Text style={styles.camMsg}>Autorise l'appareil photo pour vérifier ta garde.</Text> : null}
          {useCam && camError ? <Text style={styles.camMsg}>Caméra indisponible : {camError}</Text> : null}
        </View>

        <View style={styles.bottom}>
          {listen ? (
            <Text style={styles.hint}>
              {voiceState === 'listening'
                ? '🎙️ Dis « pause », « reprends » ou « stop »'
                : voiceState === 'denied'
                  ? 'Autorise le micro pour les commandes vocales'
                  : voiceState === 'unavailable'
                    ? 'Commandes vocales indisponibles sur ce téléphone'
                    : ''}
            </Text>
          ) : null}
          {finished ? (
            <Button label="Voir le bilan" onPress={finish} />
          ) : (
            <View style={styles.btnRow}>
              {running ? (
                <Button label="❚❚  Pause" variant="secondary" onPress={pause} style={styles.flex} />
              ) : (
                <Button label="▶  Reprendre" variant="success" onPress={resume} style={styles.flex} />
              )}
              <Button label="■  Terminer" variant="danger" onPress={finish} style={styles.flex} />
            </View>
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md },
  headTitle: { color: colors.text, fontSize: 16, fontWeight: '800', flex: 1 },
  main: { flex: 1, overflow: 'hidden', justifyContent: 'space-between' },
  tint: { position: 'absolute', top: 0, left: 0, right: 0, height: 6 },
  topBar: { alignItems: 'center', paddingTop: spacing.md, paddingHorizontal: spacing.lg },
  segLabel: { color: '#fff', fontSize: 18, fontWeight: '800', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6, textAlign: 'center' },
  clock: { color: '#fff', fontSize: 96, fontWeight: '900', fontVariant: ['tabular-nums'], textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 8 },
  clockCam: { fontSize: 64 },
  bar: { alignSelf: 'stretch', height: 6, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.25)', overflow: 'hidden' },
  barFill: { height: 6, backgroundColor: '#fff' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  combo: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm },
  strike: { backgroundColor: 'rgba(15,23,42,0.85)', borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  strikeDef: { backgroundColor: 'rgba(14,116,144,0.9)' },
  strikeKick: { backgroundColor: 'rgba(124,58,237,0.9)' },
  strikeText: { color: '#fff', fontSize: 26, fontWeight: '900' },
  burst: { color: '#fff', fontSize: 34, fontWeight: '900', textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 8 },
  nextText: { color: '#0B0D12', fontSize: 20, fontWeight: '800', textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.75)', borderRadius: radius.md, padding: spacing.md, overflow: 'hidden' },
  paused: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: spacing.md, backgroundColor: 'rgba(15,23,42,0.8)', borderRadius: radius.md, padding: spacing.sm, overflow: 'hidden' },
  alert: { position: 'absolute', left: spacing.lg, right: spacing.lg, top: '45%', backgroundColor: RED, borderRadius: radius.md, padding: spacing.md, alignItems: 'center' },
  alertText: { color: '#fff', fontSize: 22, fontWeight: '900' },
  stats: { flexDirection: 'row', justifyContent: 'space-around', padding: spacing.md },
  stat: { backgroundColor: 'rgba(15,23,42,0.75)', borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, alignItems: 'center', minWidth: 110 },
  statVal: { color: '#fff', fontSize: 26, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statLabel: { color: '#cbd5e1', fontSize: 11, fontWeight: '700' },
  camMsg: { position: 'absolute', left: spacing.lg, right: spacing.lg, top: '40%', color: '#fff', textAlign: 'center', backgroundColor: 'rgba(15,23,42,0.85)', padding: spacing.md, borderRadius: radius.md },
  bottom: { padding: spacing.lg, gap: spacing.sm },
  hint: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  btnRow: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
