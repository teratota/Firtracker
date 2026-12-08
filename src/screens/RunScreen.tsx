import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, Vibration, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { WebView } from 'react-native-webview';
import * as Speech from 'expo-speech';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useKeepAwake } from 'expo-keep-awake';
import { Button, Card, Chip, EmptyText, Screen, SectionTitle } from '../components/ui';
import { celebrate } from '../components/MascotCelebration';
import { MAP_HTML } from '../routes/mapHtml';
import { getDb, getPlannedRoutes, PlannedRoute, saveWorkout, setPlannedRouteDone, getSettings } from '../db/database';
import {
  askGpsPermission,
  clearRun,
  computeStats,
  elapsedMs,
  fmtDuration,
  fmtPace,
  LivePoint,
  livePoints,
  readRunState,
  resumeForegroundIfNeeded,
  RunActivity,
  RunState,
  setPaused,
  startTracking,
  stopTracking,
} from '../run/tracker';
import { achievementsAfterWorkout } from '../motivation/achievements';
import { colors, radius, spacing } from '../theme';
import { formatShortDate, todayISO } from '../utils/format';

const ACTS: { id: RunActivity; label: string; emoji: string; maxSpeed: number; met: number }[] = [
  { id: 'course', label: 'Course', emoji: '🏃', maxSpeed: 9, met: 1.0 },
  { id: 'velo', label: 'Vélo', emoji: '🚴', maxSpeed: 25, met: 0.3 },
  { id: 'marche', label: 'Marche', emoji: '🚶', maxSpeed: 4, met: 0.55 },
];

interface RecordedRun {
  id: number;
  activity: RunActivity;
  date: string;
  start_time: string;
  duration_s: number;
  distance_km: number;
  elevation_m: number | null;
  track_json: string;
  splits_json: string | null;
}

async function recentRuns(): Promise<RecordedRun[]> {
  const db = await getDb();
  return db.getAllAsync<RecordedRun>('SELECT * FROM recorded_runs ORDER BY start_time DESC LIMIT 20');
}

async function exportRunGpx(r: RecordedRun) {
  const pts: number[][] = JSON.parse(r.track_json);
  const body = pts.map(([lon, lat, t]) => `      <trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}">${t ? `<time>${new Date(t).toISOString()}</time>` : ''}</trkpt>`).join('\n');
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="FitTracker" xmlns="http://www.topografix.com/GPX/1/1">\n  <trk><name>${r.activity} ${r.date}</name><type>${r.activity === 'velo' ? 'cycling' : r.activity === 'marche' ? 'walking' : 'running'}</type><trkseg>\n${body}\n  </trkseg></trk>\n</gpx>\n`;
  const uri = `${FileSystem.cacheDirectory}FitTracker-${r.activity}-${r.date}.gpx`;
  await FileSystem.writeAsStringAsync(uri, gpx);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/gpx+xml', dialogTitle: 'Exporter la sortie (GPX)' });
}

export default function RunScreen() {
  const navigation = useNavigation<any>();
  const [state, setState] = useState<RunState | null>(null);
  const [checked, setChecked] = useState(false);
  const [activity, setActivity] = useState<RunActivity>('course');
  const [routes, setRoutes] = useState<PlannedRoute[]>([]);
  const [routeId, setRouteId] = useState<number | null>(null);
  const [runs, setRuns] = useState<RecordedRun[]>([]);
  const [voice, setVoice] = useState(true);

  const reload = useCallback(async () => {
    const st = await readRunState();
    setState(st);
    setChecked(true);
    setRoutes((await getPlannedRoutes()).filter((r) => !r.done));
    setRuns(await recentRuns());
    if (st) resumeForegroundIfNeeded().catch(() => undefined);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload().catch(() => setChecked(true));
    }, [reload])
  );

  const start = async () => {
    const perm = await askGpsPermission();
    if (perm === 'denied') {
      Alert.alert('Position', "FitTracker a besoin de ta position pour enregistrer la sortie.");
      return;
    }
    const go = async (mode: 'background' | 'foreground') => {
      try {
        await startTracking(activity, routeId, mode);
        Vibration.vibrate(300);
        if (voice) Speech.speak('C’est parti !', { language: 'fr-FR' });
        await reload();
      } catch (e) {
        Alert.alert('GPS', `Impossible de démarrer le suivi.\n${String(e)}`);
      }
    };
    if (perm === 'foreground') {
      Alert.alert(
        'Suivi écran allumé',
        'Sans l’autorisation « Toujours autoriser » la position, le suivi s’arrête quand l’écran s’éteint. Tu peux l’activer dans Paramètres → Applications → FitTracker → Autorisations → Position.',
        [
          { text: 'Annuler', style: 'cancel' },
          { text: 'Démarrer quand même', onPress: () => go('foreground') },
        ]
      );
    } else go('background');
  };

  if (!checked) return <Screen title="Sortie GPS">{null}</Screen>;
  if (state)
    return (
      <LiveRun
        state={state}
        route={routes.find((r) => r.id === state.routeId) ?? null}
        voice={voice}
        onState={setState}
        onDone={reload}
      />
    );

  return (
    <Screen title="Sortie GPS" subtitle="Enregistre ta course, ta balade ou ton vélo en direct">
      <Pressable onPress={() => navigation.navigate('Workouts')} style={styles.back} accessibilityLabel="Retour aux séances">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Séances</Text>
      </Pressable>
      <Card>
        <View style={styles.chips}>
          {ACTS.map((a) => (
            <Chip key={a.id} label={`${a.emoji} ${a.label}`} selected={activity === a.id} onPress={() => setActivity(a.id)} />
          ))}
        </View>
        {routes.length ? (
          <>
            <Text style={[styles.muted, styles.mt]}>Suivre une sortie planifiée</Text>
            <View style={[styles.chips, styles.mt]}>
              <Chip label="Parcours libre" selected={routeId === null} onPress={() => setRouteId(null)} />
              {routes.slice(0, 6).map((r) => (
                <Chip key={r.id} label={`${r.name} (${r.distance_km.toFixed(1)} km)`} selected={routeId === r.id} onPress={() => setRouteId(r.id)} />
              ))}
            </View>
          </>
        ) : null}
        <View style={[styles.row, styles.mt]}>
          <Text style={[styles.muted, styles.flex]}>Annonce vocale à chaque kilomètre</Text>
          <Switch value={voice} onValueChange={setVoice} trackColor={{ true: colors.accent, false: colors.cardAlt }} accessibilityLabel="Annonces vocales" />
        </View>
        <Button label="▶️ Démarrer l’enregistrement" onPress={start} style={styles.mt} />
        <Text style={styles.small}>Le suivi continue écran éteint (notification « sortie en cours »). Pense à garder du réseau pour la carte.</Text>
      </Card>

      <SectionTitle>Sorties enregistrées</SectionTitle>
      <Card>
        {runs.length ? (
          runs.map((r) => {
            const a = ACTS.find((x) => x.id === r.activity) ?? ACTS[0];
            return (
              <Pressable
                key={r.id}
                style={styles.hRow}
                onPress={() => exportRunGpx(r).catch(() => undefined)}
                accessibilityLabel={`Sortie du ${r.date}`}
              >
                <Text style={styles.hEmoji}>{a.emoji}</Text>
                <View style={styles.flex}>
                  <Text style={styles.hTitle}>
                    {r.distance_km.toFixed(2).replace('.', ',')} km · {fmtDuration(r.duration_s * 1000)}
                  </Text>
                  <Text style={styles.small}>
                    {formatShortDate(r.date)} · {r.activity === 'velo' ? `${((r.distance_km / r.duration_s) * 3600).toFixed(1)} km/h` : `${fmtPace(r.duration_s / Math.max(r.distance_km, 0.01))} /km`}
                    {r.elevation_m ? ` · D+ ${Math.round(r.elevation_m)} m` : ''}
                  </Text>
                </View>
                <Ionicons name="share-outline" size={20} color={colors.textMuted} />
              </Pressable>
            );
          })
        ) : (
          <EmptyText>Aucune sortie enregistrée. Touche une sortie pour l’exporter en GPX.</EmptyText>
        )}
      </Card>
    </Screen>
  );
}

function LiveRun({
  state,
  route,
  voice,
  onState,
  onDone,
}: {
  state: RunState;
  route: PlannedRoute | null;
  voice: boolean;
  onState: (s: RunState | null) => void;
  onDone: () => void;
}) {
  useKeepAwake();
  const web = useRef<any>(null);
  const pts = useRef<LivePoint[]>([]);
  const lastKm = useRef(0);
  const [now, setNow] = useState(Date.now());
  const [ready, setReady] = useState(false);
  const [stats, setStats] = useState(() => computeStats([]));
  const [follow, setFollow] = useState(true);
  const [saving, setSaving] = useState(false);
  const act = ACTS.find((a) => a.id === state.activity) ?? ACTS[0];

  const send = (c: object) => web.current?.injectJavaScript(`window.cmd && window.cmd(${JSON.stringify(c)}); true;`);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const fresh = await livePoints(pts.current.length ? pts.current[pts.current.length - 1].id : 0);
      if (!alive) return;
      if (fresh.length) {
        pts.current = pts.current.concat(fresh);
        const s = computeStats(pts.current, act.maxSpeed);
        setStats(s);
        const km = Math.floor(s.distanceM / 1000);
        if (km > lastKm.current && lastKm.current >= 0) {
          const split = s.splits[s.splits.length - 1];
          const prev = s.splits[s.splits.length - 2];
          const lap = split ? (split.atMs - (prev?.atMs ?? 0)) / 1000 : null;
          if (lastKm.current > 0 || pts.current.length > fresh.length) {
            Vibration.vibrate([0, 300, 150, 300]);
            if (voice && lap) {
              const m = Math.floor(lap / 60);
              const sec = Math.round(lap % 60);
              Speech.speak(`Kilomètre ${km}. Dernier kilomètre en ${m} minutes ${sec}.`, { language: 'fr-FR' });
            }
          }
          lastKm.current = km;
        }
        if (ready) send({ type: 'live', coords: s.kept.map((p) => [p.lon, p.lat]), follow });
      }
      setNow(Date.now());
    };
    // Rattrape les points déjà enregistrés (appli relancée en cours de sortie).
    lastKm.current = -1;
    tick().then(() => {
      lastKm.current = Math.floor(computeStats(pts.current, act.maxSpeed).distanceM / 1000);
    });
    const t = setInterval(tick, 1000);
    return () => {
      alive = false;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, follow]);

  const onMessage = (raw: string) => {
    try {
      const m = JSON.parse(raw);
      if (m.type === 'ready') {
        setReady(true);
        send({ type: 'readonly', value: true });
        if (route) send({ type: 'load', waypoints: JSON.parse(route.waypoints_json), geometry: JSON.parse(route.geometry_json) });
        const last = pts.current[pts.current.length - 1];
        if (last) send({ type: 'center', lng: last.lon, lat: last.lat, zoom: 16 });
      }
    } catch {
      /* ignore */
    }
  };

  const ms = elapsedMs(state, now);
  const km = stats.distanceM / 1000;
  const avgPace = km > 0.05 ? ms / 1000 / km : null;
  // Allure instantanée : sur les ~30 dernières secondes.
  const recent = stats.kept.filter((p) => p.t >= (stats.kept[stats.kept.length - 1]?.t ?? 0) - 30000);
  let recentM = 0;
  for (let i = 1; i < recent.length; i++) recentM += Math.hypot((recent[i].lat - recent[i - 1].lat) * 111320, (recent[i].lon - recent[i - 1].lon) * 111320 * Math.cos((recent[i].lat * Math.PI) / 180));
  const recentS = recent.length > 1 ? (recent[recent.length - 1].t - recent[0].t) / 1000 : 0;
  const curPace = recentM > 20 ? recentS / (recentM / 1000) : null;
  const speed = ms > 0 ? km / (ms / 3600000) : 0;

  const togglePause = async () => {
    await setPaused(!state.pausedAt);
    onState(await readRunState());
    Vibration.vibrate(150);
  };

  const finish = () =>
    Alert.alert('Terminer la sortie ?', `${km.toFixed(2).replace('.', ',')} km · ${fmtDuration(ms)}`, [
      { text: 'Continuer', style: 'cancel' },
      {
        text: 'Abandonner',
        style: 'destructive',
        onPress: async () => {
          await clearRun();
          onDone();
        },
      },
      { text: 'Enregistrer', onPress: save },
    ]);

  const save = async () => {
    setSaving(true);
    try {
      await stopTracking();
      const all = await livePoints(0);
      const s = computeStats(all, act.maxSpeed);
      const distKm = Math.round((s.distanceM / 1000) * 100) / 100;
      const durS = Math.round(elapsedMs(state) / 1000);
      const settings = await getSettings();
      const kcal = Math.round(distKm * settings.body_weight_kg * act.met);
      const date = todayISO();
      const title = `${act.emoji} ${act.label} ${distKm.toFixed(1).replace('.', ',')} km${route ? ` · ${route.name}` : ''}`;
      const workoutId = await saveWorkout(
        { title, category: 'Cardio', date, notes: `GPS · D+ ${s.elevationM} m`, calories: kcal },
        [{ exercise_name: act.label, set_number: 1, reps: null, weight_kg: null, distance_km: distKm, duration_minutes: Math.round((durS / 60) * 10) / 10 }]
      );
      const db = await getDb();
      await db.runAsync(
        'INSERT INTO recorded_runs (workout_id, route_id, activity, date, start_time, duration_s, distance_km, elevation_m, track_json, splits_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          workoutId,
          state.routeId,
          state.activity,
          date,
          new Date(state.startedAt).toISOString(),
          durS,
          distKm,
          s.elevationM,
          JSON.stringify(s.kept.map((p) => [Math.round(p.lon * 1e6) / 1e6, Math.round(p.lat * 1e6) / 1e6, p.t])),
          JSON.stringify(s.splits),
        ]
      );
      if (state.routeId) await setPlannedRouteDone(state.routeId, true);
      await clearRun();
      const extra = await achievementsAfterWorkout(workoutId);
      const pace = distKm > 0 ? fmtPace(durS / distKm) : '—';
      celebrate({
        mood: 'joie',
        title: extra.title ?? `${distKm.toFixed(2).replace('.', ',')} km bouclés ! 🎉`,
        text: [`${fmtDuration(durS * 1000)} · ${state.activity === 'velo' ? `${((distKm / durS) * 3600).toFixed(1)} km/h` : `${pace} /km`} · ≈ ${kcal} kcal`, ...extra.lines].join('\n'),
        duration: 5000,
      });
      onDone();
    } catch (e) {
      Alert.alert('Erreur', `La sortie n'a pas pu être enregistrée.\n${String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const splits = stats.splits.map((sp, i) => ({ km: sp.km, s: (sp.atMs - (stats.splits[i - 1]?.atMs ?? 0)) / 1000 }));

  return (
    <Screen title={`${act.emoji} ${act.label} en cours`} subtitle={state.pausedAt ? '⏸️ En pause' : state.mode === 'background' ? 'Suivi actif, même écran éteint' : 'Garde l’écran allumé'}>
      <View style={styles.mapBox}>
        <WebView
          ref={web}
          source={{ html: MAP_HTML, baseUrl: 'https://fittracker.local/' }}
          originWhitelist={['*']}
          onMessage={(e: any) => onMessage(e.nativeEvent.data)}
          javaScriptEnabled
          domStorageEnabled
          style={styles.web}
        />
        <Pressable onPress={() => setFollow((f) => !f)} style={styles.followBtn} accessibilityLabel="Suivre ma position">
          <Ionicons name={follow ? 'navigate' : 'navigate-outline'} size={20} color={colors.text} />
        </Pressable>
      </View>
      <View style={styles.statsGrid}>
        <BigStat label="Durée" value={fmtDuration(ms)} />
        <BigStat label="Distance" value={`${km.toFixed(2).replace('.', ',')} km`} />
        {state.activity === 'velo' ? (
          <BigStat label="Vitesse moy." value={`${speed.toFixed(1).replace('.', ',')} km/h`} />
        ) : (
          <BigStat label="Allure actuelle" value={`${fmtPace(curPace)} /km`} />
        )}
        {state.activity === 'velo' ? (
          <BigStat label="Dénivelé +" value={`${stats.elevationM} m`} />
        ) : (
          <BigStat label="Allure moyenne" value={`${fmtPace(avgPace)} /km`} />
        )}
      </View>
      {route ? (
        <Text style={styles.routeInfo}>
          🗺️ {route.name} · reste ≈ {Math.max(0, route.distance_km - km).toFixed(1).replace('.', ',')} km
        </Text>
      ) : null}
      <View style={styles.controls}>
        <Pressable onPress={togglePause} style={[styles.ctrl, { backgroundColor: state.pausedAt ? colors.success : colors.cardAlt }]} accessibilityLabel={state.pausedAt ? 'Reprendre' : 'Pause'}>
          <Ionicons name={state.pausedAt ? 'play' : 'pause'} size={30} color={colors.text} />
        </Pressable>
        <Pressable onPress={finish} style={[styles.ctrl, styles.stop]} accessibilityLabel="Terminer la sortie">
          <Ionicons name="stop" size={30} color="#fff" />
        </Pressable>
      </View>
      {saving ? <Text style={styles.small}>Enregistrement…</Text> : null}
      {splits.length ? (
        <Card>
          <Text style={styles.hTitle}>Temps au kilomètre</Text>
          {splits.map((sp) => (
            <View key={sp.km} style={styles.split}>
              <Text style={[styles.muted, styles.flex]}>Km {sp.km}</Text>
              <Text style={styles.hTitle}>{fmtPace(sp.s)}</Text>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

function BigStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.bigStat}>
      <Text style={styles.bigVal}>{value}</Text>
      <Text style={styles.small}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  muted: { color: colors.textMuted, fontSize: 13 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 6 },
  mt: { marginTop: spacing.sm },
  hRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  hEmoji: { fontSize: 22 },
  hTitle: { color: colors.text, fontWeight: '700' },
  mapBox: { height: 260, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.card, marginBottom: spacing.md },
  web: { flex: 1, backgroundColor: colors.card },
  followBtn: {
    position: 'absolute',
    right: 10,
    top: 10,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(27,29,33,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bigStat: { width: '48.5%', backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md },
  bigVal: { color: colors.text, fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'] },
  routeInfo: { color: colors.text, marginTop: spacing.sm, fontWeight: '600' },
  controls: { flexDirection: 'row', justifyContent: 'center', gap: 40, marginVertical: spacing.lg },
  ctrl: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  stop: { backgroundColor: '#ef4444' },
  split: { flexDirection: 'row', paddingVertical: 4 },
});
