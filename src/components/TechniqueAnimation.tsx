import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, Polygon, RadialGradient, Stop } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { bounds, Camera, cycleMs, frameAt, hitPoint, Keyframe, phaseStart, project, Pt, skeleton } from '../martial/pose';
import { colors, radius, spacing } from '../theme';

type LimbId = 'la' | 'ra' | 'll' | 'rl';

interface Props {
  frames: Keyframe[];
  /** Membre qui travaille, surligné. */
  limb: LimbId;
  height?: number;
}

const SPEEDS = [1, 0.5, 0.25];
const VIEWS: { label: string; cam: Camera }[] = [
  { label: '3/4', cam: { yaw: 35, pitch: 14 } },
  { label: 'Profil', cam: { yaw: 0, pitch: 6 } },
  { label: 'Face', cam: { yaw: 90, pitch: 8 } },
  { label: 'Dessus', cam: { yaw: 30, pitch: 55 } },
];

/**
 * Personnage 3D (perspective, volumes, ombre au sol) qui exécute la technique en boucle.
 * On fait tourner la caméra au doigt ; ralenti et lecture pas à pas (un appui sur une phase fige la pose).
 */
export default function TechniqueAnimation({ frames, limb, height = 260 }: Props) {
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [cam, setCam] = useState<Camera>(VIEWS[0].cam);
  const [spin, setSpin] = useState(false);
  const clock = useRef({ last: 0, ms: 0 });
  const camRef = useRef(cam);
  camRef.current = cam;
  const drag = useRef<Camera>(cam);

  const box = useMemo(() => bounds(frames), [frames]);
  const center: Pt = useMemo(() => ({ x: (box.min.x + box.max.x) / 2, y: (box.min.y + box.max.y) / 2, z: 0 }), [box]);
  // Cadre fixe, assez grand pour toutes les orientations de la caméra : rien ne saute en tournant.
  const view = useMemo(() => {
    const hx = Math.max(box.max.x - center.x, center.x - box.min.x, 30) + 12;
    const hz = Math.max(Math.abs(box.min.z), Math.abs(box.max.z), 22) + 10;
    const r = Math.hypot(hx, hz);
    const hy = (box.max.y - box.min.y) / 2 + 8;
    const w = 2 * r;
    const h = 2 * (hy + r * 0.22);
    return { x: -w / 2, y: -h / 2 + r * 0.1, w, h };
  }, [box, center]);

  useEffect(() => {
    setMs(0);
    clock.current.ms = 0;
  }, [frames]);

  useEffect(() => {
    if (!playing && !spin) return;
    let raf = 0;
    clock.current.last = Date.now();
    const tick = () => {
      const now = Date.now();
      const dt = now - clock.current.last;
      clock.current.last = now;
      if (playing) {
        clock.current.ms += dt * speed;
        setMs(clock.current.ms);
      }
      if (spin) setCam((c) => ({ ...c, yaw: c.yaw + dt * 0.025 }));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, spin]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          drag.current = camRef.current;
          setSpin(false);
        },
        onPanResponderMove: (_, g) =>
          setCam({ yaw: drag.current.yaw - g.dx * 0.6, pitch: Math.max(-10, Math.min(75, drag.current.pitch + g.dy * 0.4)) }),
      }),
    []
  );

  const f = frameAt(frames, ms);
  const s = skeleton(f.pose);
  const total = cycleMs(frames);
  const progress = (((ms % total) + total) % total) / total;
  const P = (p: Pt) => project(p, cam, center);
  const ground = (p: Pt) => P({ x: p.x, y: 0, z: p.z });

  // Sol : quadrillage autour du personnage.
  const gx0 = Math.floor((box.min.x - 20) / 10) * 10;
  const gx1 = Math.ceil((box.max.x + 20) / 10) * 10;
  const gz = 30;
  const grid: React.ReactNode[] = [];
  for (let x = gx0; x <= gx1; x += 10) {
    const a = P({ x, y: 0, z: -gz });
    const b = P({ x, y: 0, z: gz });
    grid.push(<Line key={`gx${x}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colors.border} strokeWidth={0.7} />);
  }
  for (let z = -gz; z <= gz; z += 10) {
    const a = P({ x: gx0, y: 0, z });
    const b = P({ x: gx1, y: 0, z });
    grid.push(<Line key={`gz${z}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colors.border} strokeWidth={0.7} />);
  }
  // Ligne d'attaque (vers la cible).
  const la0 = P({ x: gx0, y: 0, z: 0 });
  const la1 = P({ x: gx1, y: 0, z: 0 });

  // Os du corps : triés du plus loin au plus proche (peintre).
  type Item = { depth: number; node: (key: string) => React.ReactNode };
  const items: Item[] = [];
  const bodyColor = colors.text;
  const shade = (depth: number) => Math.max(0.45, Math.min(1, 1 - (depth - 260) / 55));
  const bone = (a: Pt, b: Pt, width: number, color: string) => {
    const pa = P(a);
    const pb = P(b);
    const depth = (pa.depth + pb.depth) / 2;
    items.push({
      depth,
      node: (key) => (
        <Line key={key} x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke={color} strokeOpacity={shade(depth)} strokeWidth={width * ((pa.k + pb.k) / 2)} strokeLinecap="round" />
      ),
    });
  };
  const limbColor = (m: LimbId) => (m === limb ? colors.accent : bodyColor);
  const hand = (elbow: Pt, p: Pt, open: boolean, color: string) => {
    if (open) {
      const len = Math.hypot(p.x - elbow.x, p.y - elbow.y, p.z - elbow.z) || 1;
      const tip = { x: p.x + ((p.x - elbow.x) / len) * 5, y: p.y + ((p.y - elbow.y) / len) * 5, z: p.z + ((p.z - elbow.z) / len) * 5 };
      bone(p, tip, 3.6, color);
    } else {
      const q = P(p);
      items.push({ depth: q.depth - 0.5, node: (key) => <Circle key={key} cx={q.x} cy={q.y} r={4.8 * q.k} fill={color} fillOpacity={shade(q.depth)} /> });
    }
  };

  // Buste en volume : plaque entre épaules et hanches.
  const torsoPts = [s.shL, s.shR, s.hipR, s.hipL].map(P);
  const torsoDepth = torsoPts.reduce((d, p) => d + p.depth, 0) / 4;
  items.push({
    depth: torsoDepth,
    node: (key) => (
      <Polygon
        key={key}
        points={torsoPts.map((p) => `${p.x},${p.y}`).join(' ')}
        fill={colors.cardAlt}
        stroke={bodyColor}
        strokeOpacity={0.9}
        strokeWidth={3}
        strokeLinejoin="round"
      />
    ),
  });
  bone({ x: (s.shL.x + s.shR.x) / 2, y: s.shL.y, z: (s.shL.z + s.shR.z) / 2 }, s.head, 4.5, bodyColor);
  for (const [m, a, b, c] of [
    ['rl', s.hipR, s.kneeR, s.footR],
    ['ll', s.hipL, s.kneeL, s.footL],
    ['ra', s.shR, s.elbowR, s.handR],
    ['la', s.shL, s.elbowL, s.handL],
  ] as [LimbId, Pt, Pt, Pt][]) {
    const leg = m[1] === 'l';
    bone(a, b, leg ? 7 : 6, limbColor(m));
    bone(b, c, leg ? 6 : 5, limbColor(m));
    if (leg) {
      // Pied : petit segment vers l'avant.
      bone(c, { x: c.x + 4, y: c.y, z: c.z }, 3.4, limbColor(m));
    }
  }
  hand(s.elbowL, s.handL, s.lh === 'open', limbColor('la'));
  hand(s.elbowR, s.handR, s.rh === 'open', limbColor('ra'));
  const head = P(s.head);
  items.push({ depth: head.depth, node: (key) => <Circle key={key} cx={head.x} cy={head.y} r={8.5 * head.k} fill="url(#head)" stroke={bodyColor} strokeWidth={1.2} /> });
  items.sort((a, b) => b.depth - a.depth);

  // Ombre : le squelette écrasé au sol.
  const shadowBones: [Pt, Pt][] = [
    [s.hipL, s.kneeL],
    [s.kneeL, s.footL],
    [s.hipR, s.kneeR],
    [s.kneeR, s.footR],
    [s.hipL, s.shL],
    [s.hipR, s.shR],
    [s.shL, s.elbowL],
    [s.elbowL, s.handL],
    [s.shR, s.elbowR],
    [s.elbowR, s.handR],
  ];

  const hit = f.hit ? P(hitPoint(s, f.hit.at)) : null;

  const goPhase = (i: number) => {
    setPlaying(false);
    clock.current.ms = phaseStart(frames, i);
    setMs(clock.current.ms);
  };

  return (
    <View>
      <View style={[styles.stage, { height }]} {...pan.panHandlers}>
        <Svg width="100%" height="100%" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}>
          <Defs>
            <RadialGradient id="head" cx="35%" cy="35%" r="70%">
              <Stop offset="0" stopColor="#ffffff" stopOpacity={0.95} />
              <Stop offset="1" stopColor={colors.cardAlt} stopOpacity={1} />
            </RadialGradient>
          </Defs>
          {grid}
          <Line x1={la0.x} y1={la0.y} x2={la1.x} y2={la1.y} stroke={colors.accent} strokeOpacity={0.35} strokeWidth={1.2} strokeDasharray="3 3" />
          {shadowBones.map(([a, b], i) => {
            const pa = ground(a);
            const pb = ground(b);
            return <Line key={`sh${i}`} x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} stroke="#000" strokeOpacity={0.22} strokeWidth={5 * pa.k} strokeLinecap="round" />;
          })}
          {items.map((it, i) => it.node(`b${i}`))}
          {hit ? <Circle cx={hit.x} cy={hit.y} r={(5 + 10 * f.hit!.age) * hit.k} fill="none" stroke={colors.warning} strokeWidth={2.5} opacity={1 - f.hit!.age} /> : null}
        </Svg>
        <View style={styles.phase} pointerEvents="none">
          <Text style={styles.phaseText}>{f.label}</Text>
        </View>
        <View style={styles.dragHint} pointerEvents="none">
          <Ionicons name="hand-left-outline" size={12} color={colors.textDim} />
          <Text style={styles.dragText}>Glisse pour tourner</Text>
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
          <Pressable key={v} onPress={() => setSpeed(v)} style={[styles.pill, speed === v && styles.pillOn]} accessibilityLabel={`Vitesse ${v}`}>
            <Text style={[styles.pillText, speed === v && styles.pillTextOn]}>{v === 1 ? '1×' : v === 0.5 ? '½×' : '¼×'}</Text>
          </Pressable>
        ))}
        <View style={styles.flex} />
        <Pressable onPress={() => setSpin(!spin)} style={[styles.pill, spin && styles.pillOn]} accessibilityLabel="Rotation automatique">
          <Ionicons name="sync" size={15} color={spin ? '#fff' : colors.textMuted} />
        </Pressable>
      </View>
      <View style={[styles.controls, styles.mtXs]}>
        {VIEWS.map((v) => (
          <Pressable
            key={v.label}
            onPress={() => {
              setSpin(false);
              setCam(v.cam);
            }}
            style={styles.pill}
            accessibilityLabel={`Vue ${v.label}`}
          >
            <Text style={styles.pillText}>{v.label}</Text>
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
  stage: { borderRadius: radius.lg, backgroundColor: colors.card, overflow: 'hidden' },
  phase: { position: 'absolute', left: 10, top: 10, right: 10, alignItems: 'flex-start' },
  phaseText: { color: '#fff', backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, fontSize: 12, fontWeight: '800', overflow: 'hidden' },
  dragHint: { position: 'absolute', right: 10, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4 },
  dragText: { color: colors.textDim, fontSize: 10 },
  progress: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(0,0,0,0.15)' },
  progressFill: { height: 3, backgroundColor: colors.accent },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: spacing.sm },
  mtXs: { marginTop: spacing.xs },
  flex: { flex: 1 },
  ctrl: { backgroundColor: colors.cardAlt, borderRadius: radius.pill, padding: 8 },
  pill: { backgroundColor: colors.cardAlt, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 },
  pillOn: { backgroundColor: colors.accent },
  pillText: { color: colors.textMuted, fontWeight: '700', fontSize: 13 },
  pillTextOn: { color: '#fff' },
  legend: { color: colors.textDim, fontSize: 11, flex: 1, textAlign: 'right' },
  stepsTitle: { color: colors.textMuted, fontSize: 12, fontWeight: '700', marginTop: spacing.md, marginBottom: 2 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, paddingHorizontal: 6, borderRadius: radius.sm },
  stepRowOn: { backgroundColor: colors.card },
  stepNum: { width: 22, height: 22, borderRadius: 11, textAlign: 'center', lineHeight: 22, fontSize: 12, fontWeight: '800', color: colors.textMuted, backgroundColor: colors.card, overflow: 'hidden' },
  stepNumOn: { backgroundColor: colors.accent, color: '#fff' },
  stepText: { color: colors.text, fontSize: 13, flex: 1 },
});
