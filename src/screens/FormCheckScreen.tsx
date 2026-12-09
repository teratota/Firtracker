import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import Svg, { Circle, G, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { Button, Card, Chip, EmptyText, Screen, SectionTitle } from '../components/ui';
import { analyzeVideo, cancelAnalysis, poseAvailable } from '../../modules/pose-analysis';
import {
  Analysis,
  analyzePoses,
  BONES,
  EXERCISE_LIST,
  EXERCISES,
  ExerciseId,
  JOINTS,
  liveValues,
  RepResult,
  Status,
  statusColor,
} from '../form/analysis';
import { deleteFormCheck, readFormChecks, saveFormCheck, SavedFormCheck } from '../form/store';
import { readBodyProfile } from '../body/body';
import { colors, radius, spacing } from '../theme';
import { formatShortDate, todayISO } from '../utils/format';

const LIME = '#a3e635';
const MARK = '#8b5cf6';
const fr = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

/** Analyse de technique par vidéo : squelette, trajectoire et vitesse de barre, contrôles notés et conseils. */
export default function FormCheckScreen() {
  const navigation = useNavigation<any>();
  const { width: winW, height: winH } = useWindowDimensions();
  const [exercise, setExercise] = useState<ExerciseId>('press');
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [slow, setSlow] = useState(false);
  const [saved, setSaved] = useState(false);
  const [history, setHistory] = useState<SavedFormCheck[]>([]);
  const [cardW, setCardW] = useState(winW - 2 * spacing.lg);

  useFocusEffect(
    useCallback(() => {
      setHistory(readFormChecks());
    }, [])
  );

  const run = async (source: 'camera' | 'library') => {
    try {
      const perm =
        source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) throw new Error(source === 'camera' ? "Accès à l'appareil photo refusé." : 'Accès aux vidéos refusé.');
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['videos'], videoMaxDuration: 45 };
      const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      const durMs = asset.duration ?? 15000;
      const fps = durMs <= 20000 ? 10 : durMs <= 40000 ? 8 : 6;
      setAnalysis(null);
      setSaved(false);
      setProgress({ done: 0, total: 1 });
      const [video, body] = await Promise.all([
        analyzeVideo(asset.uri, { fps, maxSide: 640, maxDurationMs: 60000 }, (done, total) => setProgress({ done, total })),
        readBodyProfile(),
      ]);
      const a = analyzePoses(video, exercise, body.heightCm);
      setAnalysis(a);
      setFrame(a.reps[0]?.start ?? 0);
      setPlaying(a.reps.length > 0);
      if (!a.reps.length)
        Alert.alert(
          'Aucune répétition repérée',
          `Le mouvement n'a pas été reconnu comme « ${EXERCISES[exercise].label} ». Vérifie l'exercice choisi et filme bien de profil.`
        );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!/annul/i.test(msg)) Alert.alert('Analyse impossible', msg);
    } finally {
      setProgress(null);
    }
  };

  // Lecture image par image.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!playing || !analysis) return;
    const f = analysis.frames;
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
  }, [playing, frame, analysis, slow]);

  const save = () => {
    if (!analysis) return;
    saveFormCheck(analysis, todayISO());
    setSaved(true);
    setHistory(readFormChecks());
  };

  const reset = () => {
    setPlaying(false);
    setAnalysis(null);
  };

  return (
    <Screen title="Analyse de mouvement" subtitle="Filme une série, l'appli note ta technique">
      <Pressable onPress={() => navigation.navigate('Workouts')} style={styles.back} accessibilityLabel="Retour aux séances">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Séances</Text>
      </Pressable>

      {!analysis ? (
        <Card>
          <Text style={styles.label}>Exercice</Text>
          <View style={styles.chips}>
            {EXERCISE_LIST.map((e) => (
              <Chip key={e.id} label={`${e.emoji} ${e.label}`} selected={exercise === e.id} onPress={() => setExercise(e.id)} />
            ))}
          </View>
          <Text style={styles.small}>{EXERCISES[exercise].hint} Téléphone stable, 2 à 4 mètres, une série de 1 à 10 répétitions.</Text>
          {progress ? (
            <View style={styles.mt}>
              <Text style={styles.small}>
                Analyse sur le téléphone… {progress.total > 1 ? `${Math.round((100 * progress.done) / progress.total)} %` : ''}
              </Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${(100 * progress.done) / Math.max(1, progress.total)}%` }]} />
              </View>
              <Button label="Annuler" variant="ghost" small onPress={cancelAnalysis} style={styles.mt} />
            </View>
          ) : poseAvailable ? (
            <View style={[styles.row, styles.mt]}>
              <Button label="🎥 Filmer" onPress={() => run('camera')} style={styles.flex} />
              <Button label="Choisir une vidéo" variant="secondary" onPress={() => run('library')} style={styles.flex} />
            </View>
          ) : (
            <Text style={[styles.small, styles.mt]}>L'analyse de mouvement demande la dernière version de l'appli.</Text>
          )}
          <Text style={[styles.hint, styles.mt]}>
            Tout se fait sur le téléphone, hors-ligne : la vidéo n'est envoyée nulle part. Renseigne ta taille (Poids → Composition) pour des
            vitesses et des distances exactes.
          </Text>
        </Card>
      ) : (
        <View onLayout={(e) => setCardW(e.nativeEvent.layout.width)}>
          <Result
            a={analysis}
            frame={frame}
            setFrame={(i) => {
              setPlaying(false);
              setFrame(i);
            }}
            playing={playing}
            togglePlay={() => {
              if (!playing && frame >= analysis.frames.length - 1) setFrame(0);
              setPlaying(!playing);
            }}
            slow={slow}
            toggleSlow={() => setSlow(!slow)}
            width={cardW}
            maxH={winH * 0.6}
          />
          <View style={[styles.row, styles.mt]}>
            <Button label="Nouvelle analyse" variant="secondary" onPress={reset} style={styles.flex} />
            <Button label={saved ? 'Enregistrée ✓' : 'Enregistrer'} disabled={saved || !analysis.reps.length} onPress={save} style={styles.flex} />
          </View>
        </View>
      )}

      <SectionTitle right={history.length ? <Text style={styles.hint}>Appui long = effacer</Text> : undefined}>Historique</SectionTitle>
      {history.length ? (
        history.slice(0, 15).map((h) => (
          <Pressable
            key={h.id}
            onLongPress={() => {
              deleteFormCheck(h.id);
              setHistory(readFormChecks());
            }}
            delayLongPress={400}
            style={styles.histRow}
          >
            <Text style={styles.histScore}>{h.average}</Text>
            <View style={styles.flex}>
              <Text style={styles.title}>
                {EXERCISES[h.exercise].emoji} {EXERCISES[h.exercise].label} · {h.scores.length} rép.
              </Text>
              <Text style={styles.small}>
                {formatShortDate(h.date)} · scores {h.scores.join(' / ')} · vitesse max {fr(Math.max(...h.peakSpeeds), 2)} m/s
              </Text>
              {h.cue ? <Text style={styles.hint}>{h.cue}</Text> : null}
            </View>
          </Pressable>
        ))
      ) : (
        <EmptyText>Aucune analyse enregistrée.</EmptyText>
      )}
    </Screen>
  );
}

/* ----------------------------------------------------------------------------------------- */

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

  const speed = f.speed;
  const dir = Math.abs(speed) < 0.05 ? 'immobile' : speed > 0 ? 'qui monte' : 'qui descend';
  const step = (d: number) => setFrame(Math.max(0, Math.min(a.frames.length - 1, frame + d)));

  return (
    <>
      <Card style={styles.noPad}>
        <View style={[styles.video, { width: viewW, height: viewH }]}>
          <Image source={{ uri: f.uri }} style={{ width: viewW, height: viewH }} fadeDuration={0} resizeMode="stretch" />
          <Svg width={viewW} height={viewH} style={StyleSheet.absoluteFill}>
            {a.exercise !== 'pushup' ? (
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
            {BONES.map(([j1, j2]) => {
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
                })}
            {JOINTS.filter((j) => j !== 'nose').map((j) => (
              <Circle key={j} cx={f.sk[j].x * k} cy={f.sk[j].y * k} r={4} fill="#0f172a" stroke="#ffffff" strokeWidth={1.5} />
            ))}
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
        <View style={styles.controls}>
          <Pressable onPress={() => step(-1)} hitSlop={8} accessibilityLabel="Image précédente">
            <Ionicons name="play-skip-back" size={20} color={colors.text} />
          </Pressable>
          <Pressable onPress={props.togglePlay} hitSlop={8} accessibilityLabel={props.playing ? 'Pause' : 'Lecture'}>
            <Ionicons name={props.playing ? 'pause-circle' : 'play-circle'} size={36} color={colors.accent} />
          </Pressable>
          <Pressable onPress={() => step(1)} hitSlop={8} accessibilityLabel="Image suivante">
            <Ionicons name="play-skip-forward" size={20} color={colors.text} />
          </Pressable>
          <Pressable onPress={props.toggleSlow} style={styles.speedBtn} accessibilityLabel="Vitesse de lecture">
            <Text style={styles.speedText}>{props.slow ? '×0,5' : '×1'}</Text>
          </Pressable>
          <Text style={styles.small}>
            {fr(f.t / 1000)} / {fr(a.frames[a.frames.length - 1].t / 1000)} s
          </Text>
        </View>
        <Scrubber a={a} frame={frame} setFrame={setFrame} />
      </Card>

      <Card>
        <View style={styles.headRow}>
          <View style={styles.flex}>
            <Text style={styles.exTitle}>{def.label.toUpperCase()}</Text>
            <Text style={styles.hint}>
              {rep ? `vue de profil · répétition ${rep.index + 1} sur ${a.reps.length}` : 'aucune répétition repérée'}
            </Text>
          </View>
          {rep ? (
            <Text style={styles.bigScore}>
              {inRep ? rep.score : '—'}
              <Text style={styles.small}>/100</Text>
            </Text>
          ) : null}
        </View>

        {rep ? (
          <>
            <View style={styles.chips}>
              {rep.phases.map((p) => (
                <View key={p.key} style={[styles.phase, f.phase?.key === p.key && f.rep === rep.index && styles.phaseOn]}>
                  <Text style={[styles.phaseText, f.phase?.key === p.key && f.rep === rep.index && styles.phaseTextOn]}>{p.label}</Text>
                </View>
              ))}
            </View>
            <View style={styles.repRow}>
              {a.reps.map((r) => (
                <Pressable
                  key={r.index}
                  onPress={() => setFrame(r.start)}
                  style={[styles.repTab, r.index === rep.index && styles.repTabOn]}
                  accessibilityLabel={`Répétition ${r.index + 1}`}
                >
                  <Text style={styles.hint}>rép. {r.index + 1}</Text>
                  <Text style={[styles.repScore, { color: scoreColor(r.score) }]}>{r.index === rep.index && !inRep ? '—' : r.score}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        <Text style={[styles.label, styles.mt]}>{def.signalLabel}</Text>
        <SignalChart a={a} frame={frame} width={Math.max(100, width - 2 * spacing.lg)} />

        <View style={styles.speedRow}>
          <Text style={styles.bigSpeed}>{fr(Math.abs(speed), 2)}</Text>
          <Text style={styles.small}> m/s </Text>
          <Text style={[styles.small, { color: speed > 0.05 ? '#22d3ee' : speed < -0.05 ? '#f59e0b' : colors.textDim }]}>
            {speed > 0.05 ? '▲' : speed < -0.05 ? '▼' : '■'} barre {dir}
          </Text>
        </View>

        {rep ? (
          <>
            <Text style={styles.label}>Répétition {rep.index + 1} en chiffres</Text>
            <View style={styles.grid}>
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

        <Text style={[styles.label, styles.mt]}>En direct</Text>
        {live.map((l) => (
          <View key={l.label} style={styles.liveRow}>
            {l.n ? (
              <View style={[styles.liveNum, { backgroundColor: (l.joint && jointStatus(l.joint) && statusColor(jointStatus(l.joint)!)) || MARK }]}>
                <Text style={styles.liveNumText}>{l.n}</Text>
              </View>
            ) : (
              <View style={styles.liveDot} />
            )}
            <Text style={[styles.small, styles.flex]}>{l.label}</Text>
            <Text style={styles.liveVal}>{l.value}</Text>
          </View>
        ))}

        {rep ? (
          <>
            <Text style={[styles.label, styles.mt]}>Contrôles de la répétition {rep.index + 1}</Text>
            {rep.checks.map((c) => {
              const st = checkState(c);
              return (
                <View key={c.id} style={styles.liveRow}>
                  <View style={[styles.square, { backgroundColor: statusColor(st) }]} />
                  <Text style={[styles.small, styles.flex, st === 'wait' && styles.dim]}>{c.label}</Text>
                  <Text style={[styles.checkVal, { color: st === 'wait' ? colors.textDim : statusColor(st) }]}>
                    {st === 'wait' ? 'en attente' : c.text}
                  </Text>
                </View>
              );
            })}
            {inRep && frame >= Math.min(...rep.checks.map((c) => c.at), rep.end) ? (
              <View style={[styles.cue, { backgroundColor: cueBg(rep, frame) }]}>
                <Text style={styles.cueText}>{cueText(rep, frame, def.goodCue)}</Text>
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
    <View style={styles.num}>
      <Text style={styles.hint}>{label}</Text>
      <Text style={styles.numVal}>{show ? value : '…'}</Text>
    </View>
  );
}

function Scrubber({ a, frame, setFrame }: { a: Analysis; frame: number; setFrame: (i: number) => void }) {
  const [w, setW] = useState(1);
  const n = a.frames.length;
  const seek = (x: number) => setFrame(Math.max(0, Math.min(n - 1, Math.round((x / w) * (n - 1)))));
  return (
    <View
      style={styles.scrub}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => seek(e.nativeEvent.locationX)}
      onResponderMove={(e) => seek(e.nativeEvent.locationX)}
    >
      <View style={styles.scrubTrack} />
      {a.reps.map((r) => (
        <View
          key={r.index}
          style={[styles.scrubRep, { left: (r.start / (n - 1)) * w, width: Math.max(2, ((r.end - r.start) / (n - 1)) * w), backgroundColor: scoreColor(r.score) }]}
        />
      ))}
      <View style={[styles.scrubKnob, { left: (frame / Math.max(1, n - 1)) * w - 7 }]} />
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

const styles = StyleSheet.create({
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
