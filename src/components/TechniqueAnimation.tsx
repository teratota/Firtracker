import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { bounds, cycleMs, frameAt, hitPoint, Keyframe, phaseStart, skeleton, Pt } from '../martial/pose';
import { colors, radius, spacing } from '../theme';

interface Props {
  frames: Keyframe[];
  /** Membre qui travaille, surligné. */
  limb: 'la' | 'ra' | 'll' | 'rl';
  height?: number;
}

const SPEEDS = [1, 0.5, 0.25];

/**
 * Bonhomme animé de profil qui exécute la technique en boucle, avec ralenti et lecture pas à pas
 * (un appui sur une phase fige l'animation sur cette pose).
 */
export default function TechniqueAnimation({ frames, limb, height = 230 }: Props) {
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const box = useMemo(() => bounds(frames), [frames]);
  const clock = useRef({ last: 0, ms: 0 });

  useEffect(() => {
    setMs(0);
    clock.current.ms = 0;
  }, [frames]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    clock.current.last = Date.now();
    const tick = () => {
      const now = Date.now();
      clock.current.ms += (now - clock.current.last) * speed;
      clock.current.last = now;
      setMs(clock.current.ms);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  const f = frameAt(frames, ms);
  const s = skeleton(f.pose);
  const total = cycleMs(frames);
  const progress = (((ms % total) + total) % total) / total;

  const accent = colors.accent;
  const back = colors.textDim;
  const front = colors.text;
  const col = (m: 'la' | 'ra' | 'll' | 'rl') => (m === limb ? accent : m[0] === 'r' ? back : front);
  const w = (m: 'la' | 'ra' | 'll' | 'rl') => (m === limb ? 4.2 : m[0] === 'r' ? 3.2 : 3.6);
  const seg = (a: Pt, b: Pt, color: string, width: number, key: string) => (
    <Line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={width} strokeLinecap="round" />
  );
  const hand = (p: Pt, open: boolean, color: string, key: string) =>
    open ? (
      <Rect key={key} x={p.x - 2.2} y={p.y - 3.5} width={4.4} height={7} rx={1.6} fill={color} />
    ) : (
      <Circle key={key} cx={p.x} cy={p.y} r={3.3} fill={color} />
    );

  const hit = f.hit ? hitPoint(s, f.hit.at) : null;
  const neckBase = { x: (s.hipL.x + s.hipR.x) / 2, y: s.hipL.y };

  const goPhase = (i: number) => {
    setPlaying(false);
    clock.current.ms = phaseStart(frames, i);
    setMs(clock.current.ms);
  };

  return (
    <View>
      <View style={[styles.stage, { height }]}>
        <Svg width="100%" height="100%" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}>
          <Line x1={box.x} y1={0} x2={box.x + box.w} y2={0} stroke={colors.border} strokeWidth={1.5} />
          {/* Membres du côté arrière (plus loin), puis buste et tête, puis côté avant. */}
          {seg(s.hipR, s.kneeR, col('rl'), w('rl'), 'rl1')}
          {seg(s.kneeR, s.footR, col('rl'), w('rl'), 'rl2')}
          {seg(s.shR, s.elbowR, col('ra'), w('ra'), 'ra1')}
          {seg(s.elbowR, s.handR, col('ra'), w('ra'), 'ra2')}
          {hand(s.handR, s.rh === 'open', col('ra'), 'rh')}
          {seg(neckBase, s.neck, front, 4.4, 'torso')}
          {seg(s.shL, s.shR, front, 3, 'shoulders')}
          {seg(s.hipL, s.hipR, front, 3, 'hips')}
          <Circle cx={s.head.x} cy={s.head.y} r={7.5} fill={colors.card} stroke={front} strokeWidth={2.4} />
          {seg(s.hipL, s.kneeL, col('ll'), w('ll'), 'll1')}
          {seg(s.kneeL, s.footL, col('ll'), w('ll'), 'll2')}
          {seg(s.shL, s.elbowL, col('la'), w('la'), 'la1')}
          {seg(s.elbowL, s.handL, col('la'), w('la'), 'la2')}
          {hand(s.handL, s.lh === 'open', col('la'), 'lh')}
          {hit ? <Circle cx={hit.x} cy={hit.y} r={5 + 10 * f.hit!.age} fill="none" stroke={colors.warning} strokeWidth={2.5} opacity={1 - f.hit!.age} /> : null}
        </Svg>
        <View style={styles.phase} pointerEvents="none">
          <Text style={styles.phaseText}>{f.label}</Text>
        </View>
        <View style={styles.progress} pointerEvents="none">
          <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
        </View>
      </View>

      <View style={styles.controls}>
        <Pressable onPress={() => setPlaying(!playing)} style={styles.ctrl} accessibilityLabel={playing ? 'Pause' : 'Lecture'}>
          <Ionicons name={playing ? 'pause' : 'play'} size={18} color={colors.accent} />
        </Pressable>
        {SPEEDS.map((v) => (
          <Pressable key={v} onPress={() => setSpeed(v)} style={[styles.speed, speed === v && styles.speedOn]} accessibilityLabel={`Vitesse ${v}`}>
            <Text style={[styles.speedText, speed === v && styles.speedTextOn]}>{v === 1 ? '1×' : v === 0.5 ? '½×' : '¼×'}</Text>
          </Pressable>
        ))}
        <Text style={styles.legend}>
          <Text style={{ color: colors.accent }}>■</Text> membre qui travaille
        </Text>
      </View>

      <Text style={styles.stepsTitle}>Pas à pas (touche une phase)</Text>
      {frames.map((k, i) => (
        <Pressable key={i} onPress={() => goPhase(i)} style={[styles.stepRow, f.index === i && styles.stepRowOn]}>
          <Text style={[styles.stepNum, f.index === i && styles.stepNumOn]}>{i + 1}</Text>
          <Text style={styles.stepText}>{k.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { borderRadius: radius.lg, backgroundColor: colors.cardAlt, overflow: 'hidden', padding: spacing.sm },
  phase: { position: 'absolute', left: 10, top: 10, right: 10, alignItems: 'flex-start' },
  phaseText: { color: '#fff', backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, fontSize: 12, fontWeight: '800', overflow: 'hidden' },
  progress: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(0,0,0,0.15)' },
  progressFill: { height: 3, backgroundColor: colors.accent },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.sm },
  ctrl: { backgroundColor: colors.card, borderRadius: radius.pill, padding: 8 },
  speed: { backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 },
  speedOn: { backgroundColor: colors.accent },
  speedText: { color: colors.textMuted, fontWeight: '700', fontSize: 13 },
  speedTextOn: { color: '#fff' },
  legend: { color: colors.textDim, fontSize: 11, flex: 1, textAlign: 'right' },
  stepsTitle: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginTop: spacing.md, marginBottom: 2 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, paddingHorizontal: 6, borderRadius: radius.sm },
  stepRowOn: { backgroundColor: colors.card },
  stepNum: { width: 22, height: 22, borderRadius: 11, textAlign: 'center', lineHeight: 22, fontSize: 12, fontWeight: '800', color: colors.textMuted, backgroundColor: colors.card, overflow: 'hidden' },
  stepNumOn: { backgroundColor: colors.accent, color: '#fff' },
  stepText: { color: colors.text, fontSize: 13, flex: 1 },
});
