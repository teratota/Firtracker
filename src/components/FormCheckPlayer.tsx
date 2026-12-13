import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, G, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { Card } from './ui';
import { Analysis, BONES, EXERCISES, JOINTS, landmarkIndex, liveValues, RepResult, Side, Status, statusColor } from '../form/analysis';
import { PoseSkeleton } from './PoseSkeleton';
import { colors, radius, spacing } from '../theme';

const LIME = '#a3e635';
const MARK = '#8b5cf6';
export const fr = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/** Relecture d'une analyse : vidéo image par image avec squelette, mesures, contrôles et conseil. */
export function FormCheckPlayer({ a, width, maxH }: { a: Analysis; width: number; maxH: number }) {
  const [frame, setFrame] = useState(a.reps[0]?.start ?? 0);
  const [playing, setPlaying] = useState(a.reps.length > 0);
  const [slow, setSlow] = useState(false);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!playing) return;
    const f = a.frames;
    const dt = frame < f.length - 1 ? f[frame + 1].t - f[frame].t : 100;
    timer.current = setTimeout(() => {
      if (frame >= f.length - 1) {
        setPlaying(false);
        return;
      }
      setFrame(frame + 1);
    }, dt * (slow ? 2 : 1));
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [playing, frame, a, slow]);

  return (
    <Result
      a={a}
      frame={frame}
      setFrame={(i) => {
        setPlaying(false);
        setFrame(i);
      }}
      playing={playing}
      togglePlay={() => {
        if (!playing && frame >= a.frames.length - 1) setFrame(0);
        setPlaying(!playing);
      }}
      slow={slow}
      toggleSlow={() => setSlow(!slow)}
      width={width}
      maxH={maxH}
    />
  );
}

function currentRep(a: Analysis, i: number): RepResult | null {
  let rep: RepResult | null = null;
  for (const r of a.reps) if (r.start <= i) rep = r;
  return rep ?? a.reps[0] ?? null;
}

function Result(props: {
  a: Analysis;
  frame: number;
  setFrame: (i: number) => void;
  playing: boolean;
  togglePlay: () => void;
  slow: boolean;
  toggleSlow: () => void;
  width: number;
  maxH: number;
}) {
  const { a, frame, setFrame, width } = props;
  const def = EXERCISES[a.exercise];
  const f = a.frames[frame];
  const rep = currentRep(a, frame);
  const inRep = !!rep && frame >= rep.start;
  const checkState = (c: RepResult['checks'][number]): Status | 'wait' => (!inRep || frame < c.at ? 'wait' : c.status);

  // Vue vidéo + calques.
  const ratio = a.height / Math.max(1, a.width);
  const viewH = Math.min(props.maxH, width * ratio);
  const viewW = viewH / ratio;
  const k = viewW / Math.max(1, a.width);
  const live = useMemo(() => liveValues(a, frame, rep ? rep.start : 0), [a, frame, rep]);
  const trail = useMemo(() => {
    const from = Math.max(rep ? rep.start : 0, frame - 30);
    return a.frames.slice(from, frame + 1).map((x) => x.sk[def.bar]);
  }, [a, frame, rep, def.bar]);
  const jointStatus = (j: string): Status | 'wait' | null => {
    if (!rep) return null;
    const bad = rep.checks.filter((c) => c.joint === j && checkState(c) !== 'wait' && c.status !== 'ok');
    if (!bad.length) return null;
    return bad.some((c) => c.status === 'bad') ? 'bad' : 'warn';
  };

  // Couleur d'alerte d'un point ML Kit : celle de l'articulation analysée correspondante.
  const pointColor = (i: number, side: Side | null): string | null => {
    for (const j of JOINTS) {
      const hit = side ? landmarkIndex(j, side) === i : landmarkIndex(j, 'left') === i || landmarkIndex(j, 'right') === i;
      if (hit) {
        const st = jointStatus(j);
        return st ? statusColor(st) : null;
      }
    }
    return null;
  };

  const speed = f.speed;
  const dir = Math.abs(speed) < 0.05 ? 'immobile' : speed > 0 ? 'qui monte' : 'qui descend';
  const step = (d: number) => setFrame(Math.max(0, Math.min(a.frames.length - 1, frame + d)));

  return (
    <>
      <Card style={formStyles.noPad}>
        <View style={[formStyles.video, { width: viewW, height: viewH }]}>
          {f.uri ? <Image source={{ uri: f.uri }} style={{ width: viewW, height: viewH }} fadeDuration={0} resizeMode="stretch" /> : null}
          <Svg width={viewW} height={viewH} style={StyleSheet.absoluteFill}>
            {def.midfoot ? (
              <>
                <Line x1={a.midfootX * k} y1={0} x2={a.midfootX * k} y2={viewH} stroke="#ffffff" strokeOpacity={0.6} strokeDasharray="3,5" strokeWidth={1.5} />
                <SvgText x={a.midfootX * k + 4} y={viewH - 8} fill="#ffffff" fontSize={10}>
                  milieu du pied
                </SvgText>
              </>
            ) : null}
            {trail.map((p, i) => (
              <Circle key={i} cx={p.x * k} cy={p.y * k} r={2} fill="#ffffff" opacity={0.3 + (0.7 * i) / Math.max(1, trail.length)} />
            ))}
            {f.points?.length ? (
              <PoseSkeleton points={f.points} k={k} side={rep?.side ?? a.side} colorOf={(i) => pointColor(i, rep?.side ?? a.side)} />
            ) : (
              BONES.map(([j1, j2]) => {
                const st = jointStatus(j2) ?? jointStatus(j1);
                return (
                  <Line
                    key={`${j1}-${j2}`}
                    x1={f.sk[j1].x * k}
                    y1={f.sk[j1].y * k}
                    x2={f.sk[j2].x * k}
                    y2={f.sk[j2].y * k}
                    stroke={st ? statusColor(st) : LIME}
                    strokeWidth={4}
                    strokeLinecap="round"
                    opacity={f.detected ? 1 : 0.45}
                  />
                );
              })
            )}
            <Circle cx={f.sk[def.bar].x * k} cy={f.sk[def.bar].y * k} r={9} fill="none" stroke="#22d3ee" strokeWidth={3} />
            {live
              .filter((l) => l.n && l.joint)
              .map((l) => {
                const p = f.sk[l.joint!];
                const st = jointStatus(l.joint!);
                const x = p.x * k + 16 * a.facing * -1;
                return (
                  <G key={l.n}>
                    <Circle cx={x} cy={p.y * k} r={9} fill={st ? statusColor(st) : MARK} stroke="#ffffff" strokeWidth={1.5} />
                    <SvgText x={x} y={p.y * k + 4} fill="#ffffff" fontSize={11} fontWeight="bold" textAnchor="middle">
                      {String(l.n)}
                    </SvgText>
                  </G>
                );
              })}
          </Svg>
        </View>
        <View style={formStyles.controls}>
          <Pressable onPress={() => step(-1)} hitSlop={8} accessibilityLabel="Image précédente">
            <Ionicons name="play-skip-back" size={20} color={colors.text} />
          </Pressable>
          <Pressable onPress={props.togglePlay} hitSlop={8} accessibilityLabel={props.playing ? 'Pause' : 'Lecture'}>
            <Ionicons name={props.playing ? 'pause-circle' : 'play-circle'} size={36} color={colors.accent} />
          </Pressable>
          <Pressable onPress={() => step(1)} hitSlop={8} accessibilityLabel="Image suivante">
            <Ionicons name="play-skip-forward" size={20} color={colors.text} />
          </Pressable>
          <Pressable onPress={props.toggleSlow} style={formStyles.speedBtn} accessibilityLabel="Vitesse de lecture">
            <Text style={formStyles.speedText}>{props.slow ? '×0,5' : '×1'}</Text>
          </Pressable>
          <Text style={formStyles.small}>
            {fr(f.t / 1000)} / {fr(a.frames[a.frames.length - 1].t / 1000)} s
          </Text>
        </View>
        <Scrubber a={a} frame={frame} setFrame={setFrame} />
      </Card>

      <Card>
        <View style={formStyles.headRow}>
          <View style={formStyles.flex}>
            <Text style={formStyles.exTitle}>{def.label.toUpperCase()}</Text>
            <Text style={formStyles.hint}>
              {rep ? `vue ${a.view === 'front' ? 'de face' : 'de profil'}${rep.side && a.view === 'front' ? ` · côté ${rep.side === 'left' ? 'gauche' : 'droit'}` : ''} · répétition ${rep.index + 1} sur ${a.reps.length}` : 'aucune répétition repérée'}
            </Text>
          </View>
          {rep ? (
            <Text style={formStyles.bigScore}>
              {inRep ? rep.score : '—'}
              <Text style={formStyles.small}>/100</Text>
            </Text>
          ) : null}
        </View>

        {rep ? (
          <>
            <View style={formStyles.chips}>
              {rep.phases.map((p) => (
                <View key={p.key} style={[formStyles.phase, f.phase?.key === p.key && f.rep === rep.index && formStyles.phaseOn]}>
                  <Text style={[formStyles.phaseText, f.phase?.key === p.key && f.rep === rep.index && formStyles.phaseTextOn]}>{p.label}</Text>
                </View>
              ))}
            </View>
            <View style={formStyles.repRow}>
              {a.reps.map((r) => (
                <Pressable
                  key={r.index}
                  onPress={() => setFrame(r.start)}
                  style={[formStyles.repTab, r.index === rep.index && formStyles.repTabOn]}
                  accessibilityLabel={`Répétition ${r.index + 1}`}
                >
                  <Text style={formStyles.hint}>rép. {r.index + 1}</Text>
                  <Text style={[formStyles.repScore, { color: scoreColor(r.score) }]}>{r.index === rep.index && !inRep ? '—' : r.score}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        <Text style={[formStyles.label, formStyles.mt]}>{def.signalLabel}</Text>
        <SignalChart a={a} frame={frame} width={Math.max(100, width - 2 * spacing.lg)} />

        <View style={formStyles.speedRow}>
          <Text style={formStyles.bigSpeed}>{fr(Math.abs(speed), 2)}</Text>
          <Text style={formStyles.small}> m/s </Text>
          <Text style={[formStyles.small, { color: speed > 0.05 ? '#22d3ee' : speed < -0.05 ? '#f59e0b' : colors.textDim }]}>
            {speed > 0.05 ? '▲' : speed < -0.05 ? '▼' : '■'} barre {dir}
          </Text>
        </View>

        {rep ? (
          <>
            <Text style={formStyles.label}>Répétition {rep.index + 1} en chiffres</Text>
            <View style={formStyles.grid}>
              <Num label={def.depth.label} value={Number.isFinite(rep.depth) ? `${Math.round(rep.depth)}${def.depth.unit}` : '—'} show={inRep} />
              <Num label="Temps de poussée" value={`${fr(rep.concTime)} s`} show={inRep && frame >= (rep.phases.find((p) => p.key === 'conc')?.end ?? 0)} />
              <Num label="Vitesse max" value={`${fr(rep.peakSpeed, 2)} m/s`} show={inRep && frame >= (rep.phases.find((p) => p.key === 'conc')?.end ?? 0)} />
              <Num label="Vitesse moyenne" value={`${fr(rep.meanSpeed, 2)} m/s`} show={inRep && frame >= (rep.phases.find((p) => p.key === 'conc')?.end ?? 0)} />
              <Num label="Maintien" value={`${fr(rep.holdTime)} s`} show={inRep && frame >= (rep.phases.find((p) => p.key === 'hold')?.end ?? 0)} />
              <Num label="Temps de descente" value={`${fr(rep.eccTime)} s`} show={inRep && frame >= (rep.phases.find((p) => p.key === 'ecc')?.end ?? 0)} />
              {rep.speedLoss !== null ? (
                <Num label="Vitesse vs rép. 1" value={`${rep.speedLoss > 0 ? '+' : ''}${rep.speedLoss} %`} show={inRep && frame >= rep.end} />
              ) : null}
            </View>
          </>
        ) : null}

        <Text style={[formStyles.label, formStyles.mt]}>En direct</Text>
        {live.map((l) => (
          <View key={l.label} style={formStyles.liveRow}>
            {l.n ? (
              <View style={[formStyles.liveNum, { backgroundColor: (l.joint && jointStatus(l.joint) && statusColor(jointStatus(l.joint)!)) || MARK }]}>
                <Text style={formStyles.liveNumText}>{l.n}</Text>
              </View>
            ) : (
              <View style={formStyles.liveDot} />
            )}
            <Text style={[formStyles.small, formStyles.flex]}>{l.label}</Text>
            <Text style={formStyles.liveVal}>{l.value}</Text>
          </View>
        ))}

        {rep ? (
          <>
            <Text style={[formStyles.label, formStyles.mt]}>Contrôles de la répétition {rep.index + 1}</Text>
            {rep.checks.map((c) => {
              const st = checkState(c);
              return (
                <View key={c.id} style={formStyles.liveRow}>
                  <View style={[formStyles.square, { backgroundColor: statusColor(st) }]} />
                  <Text style={[formStyles.small, formStyles.flex, st === 'wait' && formStyles.dim]}>{c.label}</Text>
                  <Text style={[formStyles.checkVal, { color: st === 'wait' ? colors.textDim : statusColor(st) }]}>
                    {st === 'wait' ? 'en attente' : c.text}
                  </Text>
                </View>
              );
            })}
            {inRep && frame >= Math.min(...rep.checks.map((c) => c.at), rep.end) ? (
              <View style={[formStyles.cue, { backgroundColor: cueBg(rep, frame) }]}>
                <Text style={formStyles.cueText}>{cueText(rep, frame, def.goodCue)}</Text>
              </View>
            ) : null}
          </>
        ) : null}
      </Card>
    </>
  );
}

/** Conseil affiché : le pire défaut déjà mesuré à cet instant de la répétition. */
function visibleWorst(rep: RepResult, frame: number) {
  return rep.checks
    .filter((c) => frame >= c.at && c.status !== 'ok')
    .sort((x, y) => (x.status === y.status ? y.weight - x.weight : x.status === 'bad' ? -1 : 1))[0];
}
function cueText(rep: RepResult, frame: number, good: string) {
  if (frame >= rep.end) return rep.cue.text;
  const w = visibleWorst(rep, frame);
  return w ? w.cue! : good.split(':')[0];
}
function cueBg(rep: RepResult, frame: number) {
  const st = frame >= rep.end ? rep.cue.status : visibleWorst(rep, frame)?.status ?? 'ok';
  return statusColor(st);
}
const scoreColor = (s: number) => (s >= 90 ? LIME : s >= 75 ? '#f59e0b' : '#f43f5e');

function Num({ label, value, show }: { label: string; value: string; show: boolean }) {
  return (
    <View style={formStyles.num}>
      <Text style={formStyles.hint}>{label}</Text>
      <Text style={formStyles.numVal}>{show ? value : '…'}</Text>
    </View>
  );
}

function Scrubber({ a, frame, setFrame }: { a: Analysis; frame: number; setFrame: (i: number) => void }) {
  const [w, setW] = useState(1);
  const n = a.frames.length;
  const seek = (x: number) => setFrame(Math.max(0, Math.min(n - 1, Math.round((x / w) * (n - 1)))));
  return (
    <View
      style={formStyles.scrub}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => seek(e.nativeEvent.locationX)}
      onResponderMove={(e) => seek(e.nativeEvent.locationX)}
    >
      <View style={formStyles.scrubTrack} />
      {a.reps.map((r) => (
        <View
          key={r.index}
          style={[formStyles.scrubRep, { left: (r.start / (n - 1)) * w, width: Math.max(2, ((r.end - r.start) / (n - 1)) * w), backgroundColor: scoreColor(r.score) }]}
        />
      ))}
      <View style={[formStyles.scrubKnob, { left: (frame / Math.max(1, n - 1)) * w - 7 }]} />
    </View>
  );
}

function SignalChart({ a, frame, width }: { a: Analysis; frame: number; width: number }) {
  const h = 90;
  const n = a.frames.length;
  const vals = a.frames.map((f) => f.signal);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = Math.max(0.01, hi - lo);
  const x = (i: number) => (i / Math.max(1, n - 1)) * width;
  const y = (v: number) => 6 + (1 - (v - lo) / span) * (h - 26);
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const maxSpeed = Math.max(0.1, ...a.frames.map((f) => Math.abs(f.speed)));
  return (
    <Svg width={width} height={h}>
      {a.reps.map((r) => (
        <Rect key={r.index} x={x(r.start)} y={0} width={x(r.end) - x(r.start)} height={h - 18} fill={colors.text} opacity={r.start <= frame && frame <= r.end ? 0.08 : 0.03} />
      ))}
      <Polyline points={pts} fill="none" stroke="#22d3ee" strokeWidth={2} />
      {/* vitesse de barre (barres roses en bas, montée seulement) */}
      {a.frames.map((f, i) =>
        f.speed > 0.05 ? (
          <Rect key={i} x={x(i) - 1} y={h - 2 - (f.speed / maxSpeed) * 14} width={2} height={(f.speed / maxSpeed) * 14} fill="#f43f5e" opacity={0.8} />
        ) : null
      )}
      <Line x1={x(frame)} y1={0} x2={x(frame)} y2={h} stroke={colors.text} strokeWidth={1.5} />
      <Path d={`M ${x(frame) - 4} 0 L ${x(frame) + 4} 0 L ${x(frame)} 6 Z`} fill={colors.text} />
      {a.reps.map((r) => (
        <SvgText key={`t${r.index}`} x={x(r.peak)} y={10} fill={colors.textDim} fontSize={9} textAnchor="middle">
          {String(r.index + 1)}
        </SvgText>
      ))}
    </Svg>
  );
}

export const formStyles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: spacing.xs },
  small: { color: colors.textMuted, fontSize: 13 },
  hint: { color: colors.textDim, fontSize: 12 },
  dim: { color: colors.textDim },
  title: { color: colors.text, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  mt: { marginTop: spacing.md },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: 'hidden', marginTop: spacing.xs },
  progressFill: { height: 8, backgroundColor: colors.accent },
  noPad: { padding: 0, overflow: 'hidden', alignItems: 'center' },
  video: { backgroundColor: '#000' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingTop: spacing.sm },
  speedBtn: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2 },
  speedText: { color: colors.text, fontWeight: '700', fontSize: 12 },
  scrub: { height: 28, width: '100%', justifyContent: 'center', paddingHorizontal: 0, marginBottom: spacing.sm },
  scrubTrack: { position: 'absolute', left: 0, right: 0, height: 4, borderRadius: 2, backgroundColor: colors.cardAlt },
  scrubRep: { position: 'absolute', height: 4, borderRadius: 2, opacity: 0.8 },
  scrubKnob: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: colors.text },
  headRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  exTitle: { color: colors.text, fontSize: 20, fontWeight: '900', letterSpacing: 0.5 },
  bigScore: { color: colors.text, fontSize: 34, fontWeight: '900' },
  phase: { borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: colors.cardAlt },
  phaseOn: { backgroundColor: '#22d3ee' },
  phaseText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  phaseTextOn: { color: '#0f172a' },
  repRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  repTab: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 4, alignItems: 'center', minWidth: 56 },
  repTabOn: { borderColor: '#22d3ee' },
  repScore: { fontSize: 18, fontWeight: '800' },
  speedRow: { flexDirection: 'row', alignItems: 'baseline', marginVertical: spacing.sm },
  bigSpeed: { color: colors.text, fontSize: 40, fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  num: { width: '47%' },
  numVal: { color: colors.text, fontSize: 18, fontWeight: '800' },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 3 },
  liveNum: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  liveNumText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  liveDot: { width: 20, alignItems: 'center', height: 6, borderRadius: 3, backgroundColor: colors.textDim, transform: [{ scaleX: 0.3 }] },
  liveVal: { color: colors.text, fontWeight: '700' },
  square: { width: 12, height: 12, borderRadius: 3 },
  checkVal: { fontSize: 13, fontWeight: '700' },
  cue: { marginTop: spacing.md, borderRadius: radius.sm, padding: spacing.sm },
  cueText: { color: '#0f172a', fontWeight: '800' },
  histRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  histScore: { color: colors.accent, fontSize: 24, fontWeight: '900', width: 44, textAlign: 'center' },
});
