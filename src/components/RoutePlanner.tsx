import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { Button, Chip } from './ui';
import { MAP_HTML } from '../routes/mapHtml';
import { getSettings, PlannedRoute, savePlannedRoute } from '../db/database';
import { todayISO } from '../utils/format';
import { colors, radius, spacing } from '../theme';

export type RouteActivity = 'course' | 'velo';

export const ACTIVITY_INFO: Record<RouteActivity, { label: string; emoji: string; color: string; profile: 'foot' | 'bike' }> = {
  course: { label: 'Course', emoji: '🏃', color: '#2EC4B6', profile: 'foot' },
  velo: { label: 'Vélo', emoji: '🚴', color: '#F5A524', profile: 'bike' },
};

/** Durée estimée : allure (min/km) en course, vitesse (km/h) à vélo. */
export function estimateMinutes(activity: RouteActivity, km: number, pace: number): number {
  return activity === 'course' ? km * pace : (km / Math.max(pace, 1)) * 60;
}

/** Dépense approximative : ~1 kcal/kg/km en course, ~0,3 kcal/kg/km à vélo (allure loisir). */
export function estimateRouteKcal(activity: RouteActivity, km: number, weightKg: number): number {
  return Math.round(km * weightKg * (activity === 'course' ? 1 : 0.3));
}

export function formatDuration(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

function addDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const p = (x: number) => (x < 10 ? `0${x}` : String(x));
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const DAY_SHORT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
function dayChipLabel(n: number): string {
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${DAY_SHORT[d.getDay()]} ${d.getDate()}`;
}

interface Props {
  visible: boolean;
  /** Sortie à rouvrir pour la modifier (null = nouvelle sortie). */
  initial: PlannedRoute | null;
  onClose: () => void;
  onSaved: () => void;
}

interface RouteState {
  waypoints: number[][];
  geometry: number[][];
  distance_m: number;
}

const EMPTY: RouteState = { waypoints: [], geometry: [], distance_m: 0 };

export default function RoutePlanner({ visible, initial, onClose, onSaved }: Props) {
  const web = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [warn, setWarn] = useState<string | null>(null);
  const [activity, setActivity] = useState<RouteActivity>('course');
  const [snap, setSnap] = useState(true);
  const [route, setRoute] = useState<RouteState>(EMPTY);
  const [pace, setPace] = useState(6); // min/km (course) ou km/h (vélo)
  const [weight, setWeight] = useState(70);
  const [name, setName] = useState('');
  const [dayOffset, setDayOffset] = useState(0);
  const [date, setDate] = useState(todayISO());
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);

  const send = (c: object) => web.current?.injectJavaScript(`window.cmd && window.cmd(${JSON.stringify(c)}); true;`);

  // Réinitialise l'écran à chaque ouverture.
  useEffect(() => {
    if (!visible) return;
    setReady(false);
    setMapError(null);
    setWarn(null);
    setBusy(false);
    const a = (initial?.activity as RouteActivity) ?? 'course';
    setActivity(a);
    setSnap(true);
    setRoute(EMPTY);
    setPace(a === 'course' ? 6 : 20);
    setName(initial?.name ?? '');
    setDate(initial?.date ?? todayISO());
    setDayOffset(initial ? -1 : 0);
    getSettings()
      .then((s) => setWeight(s.body_weight_kg || 70))
      .catch(() => {});
  }, [visible, initial]);

  // Envoie les réglages à la carte quand ils changent.
  useEffect(() => {
    if (!ready) return;
    const info = ACTIVITY_INFO[activity];
    send({ type: 'settings', profile: info.profile, snap, color: info.color });
  }, [ready, activity, snap]);

  const onReady = async () => {
    setReady(true);
    const info = ACTIVITY_INFO[activity];
    send({ type: 'settings', profile: info.profile, snap, color: info.color });
    if (initial) {
      try {
        send({ type: 'load', waypoints: JSON.parse(initial.waypoints_json), geometry: JSON.parse(initial.geometry_json) });
      } catch {
        /* tracé illisible : on repart de zéro */
      }
    } else {
      locate(false);
    }
  };

  const locate = async (ask: boolean) => {
    try {
      setLocating(true);
      let perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted && (ask || perm.canAskAgain)) perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) {
        if (ask) Alert.alert('Position', "Autorise l'accès à la position pour centrer la carte sur toi.");
        return;
      }
      const last = await Location.getLastKnownPositionAsync();
      const pos = last ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      send({ type: 'center', lng: pos.coords.longitude, lat: pos.coords.latitude, zoom: 14 });
    } catch {
      if (ask) Alert.alert('Position', 'Position introuvable pour le moment.');
    } finally {
      setLocating(false);
    }
  };

  const onMessage = (raw: string) => {
    let m: any;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (m.type === 'ready') onReady();
    else if (m.type === 'route') {
      setRoute({ waypoints: m.waypoints ?? [], geometry: m.geometry ?? [], distance_m: m.distance_m ?? 0 });
      if (m.snapped !== false) setWarn(null);
    } else if (m.type === 'busy') setBusy(!!m.value);
    else if (m.type === 'warn') setWarn(m.message);
    else if (m.type === 'error') setMapError('Carte indisponible : vérifie ta connexion Internet.');
  };

  const switchActivity = (a: RouteActivity) => {
    if (a === activity) return;
    setActivity(a);
    setPace(a === 'course' ? 6 : 20);
  };

  const km = route.distance_m / 1000;
  const minutes = estimateMinutes(activity, km, pace);
  const kcal = estimateRouteKcal(activity, km, weight);
  const info = ACTIVITY_INFO[activity];

  const save = async () => {
    if (route.geometry.length < 2 || km < 0.05) {
      Alert.alert('Tracé vide', 'Touche la carte pour poser au moins un départ et une arrivée.');
      return;
    }
    setSaving(true);
    try {
      await savePlannedRoute({
        id: initial?.id,
        name: name.trim() || `${info.emoji} ${info.label} ${km.toFixed(1).replace('.', ',')} km`,
        activity,
        date,
        distance_km: Math.round(km * 100) / 100,
        duration_min: Math.round(minutes),
        waypoints_json: JSON.stringify(route.waypoints),
        geometry_json: JSON.stringify(route.geometry),
      });
      onSaved();
    } catch (e) {
      Alert.alert('Erreur', "La sortie n'a pas pu être enregistrée.");
    } finally {
      setSaving(false);
    }
  };

  const paceLabel =
    activity === 'course'
      ? `${Math.floor(pace)}:${String(Math.round((pace % 1) * 60)).padStart(2, '0')} /km`
      : `${pace} km/h`;
  const stepPace = (dir: 1 | -1) =>
    setPace((p) =>
      activity === 'course'
        ? Math.min(12, Math.max(3, Math.round((p + dir * 0.25) * 100) / 100))
        : Math.min(45, Math.max(8, p + dir))
    );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>🗺️ {initial ? 'Modifier la sortie' : 'Planifier une sortie'}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fermer le planificateur">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.chipsRow}>
          {(Object.keys(ACTIVITY_INFO) as RouteActivity[]).map((a) => (
            <Chip
              key={a}
              label={`${ACTIVITY_INFO[a].emoji} ${ACTIVITY_INFO[a].label}`}
              selected={activity === a}
              onPress={() => switchActivity(a)}
            />
          ))}
          <Chip label={snap ? '🛤️ Suit les chemins' : '📏 Ligne droite'} selected={snap} onPress={() => setSnap((s) => !s)} />
        </View>

        <View style={styles.mapBox}>
          {visible ? (
            <WebView
              ref={web}
              source={{ html: MAP_HTML, baseUrl: 'https://fittracker.local/' }}
              originWhitelist={['*']}
              onMessage={(e: any) => onMessage(e.nativeEvent.data)}
              onError={() => setMapError('Carte indisponible : vérifie ta connexion Internet.')}
              javaScriptEnabled
              domStorageEnabled
              style={styles.web}
            />
          ) : null}
          {!ready && !mapError ? (
            <View style={styles.overlay} pointerEvents="none">
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.overlayText}>Chargement de la carte…</Text>
            </View>
          ) : null}
          {mapError ? (
            <View style={styles.overlay}>
              <Text style={styles.overlayText}>{mapError}</Text>
            </View>
          ) : null}

          <View style={styles.tools}>
            <MapTool icon="locate" label="Ma position" onPress={() => locate(true)} busy={locating} />
            <MapTool icon="arrow-undo" label="Annuler le dernier point" onPress={() => send({ type: 'undo' })} />
            <MapTool icon="sync" label="Boucler vers le départ" onPress={() => send({ type: 'loop' })} />
            <MapTool icon="swap-vertical" label="Inverser le sens" onPress={() => send({ type: 'reverse' })} />
            <MapTool icon="trash-outline" label="Effacer le tracé" onPress={() => send({ type: 'clear' })} />
          </View>
          {route.waypoints.length === 0 && ready ? (
            <View style={styles.hint} pointerEvents="none">
              <Text style={styles.hintText}>Touche la carte pour poser le départ, puis chaque étape</Text>
            </View>
          ) : null}
          {busy ? (
            <View style={styles.busy} pointerEvents="none">
              <ActivityIndicator size="small" color={colors.text} />
            </View>
          ) : null}
        </View>

        <ScrollView style={styles.panel} contentContainerStyle={styles.panelContent} keyboardShouldPersistTaps="handled">
          {warn ? <Text style={styles.warn}>⚠️ {warn}</Text> : null}
          <View style={styles.stats}>
            <Stat value={km.toFixed(2).replace('.', ',')} unit="km" />
            <Stat value={km > 0 ? formatDuration(minutes) : '—'} unit="estimé" />
            <Stat value={km > 0 ? String(kcal) : '—'} unit="kcal env." />
          </View>
          <View style={styles.paceRow}>
            <Text style={styles.paceLabel}>{activity === 'course' ? 'Allure' : 'Vitesse moyenne'}</Text>
            <Pressable onPress={() => stepPace(-1)} style={styles.paceBtn} accessibilityLabel="Diminuer">
              <Ionicons name="remove" size={18} color={colors.text} />
            </Pressable>
            <Text style={styles.paceValue}>{paceLabel}</Text>
            <Pressable onPress={() => stepPace(1)} style={styles.paceBtn} accessibilityLabel="Augmenter">
              <Ionicons name="add" size={18} color={colors.text} />
            </Pressable>
          </View>

          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={`Nom (ex. ${activity === 'course' ? 'Tour du parc' : 'Boucle des étangs'})`}
            placeholderTextColor={colors.textDim}
            style={styles.input}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>
            {[0, 1, 2, 3, 4, 5, 6].map((n) => (
              <Chip
                key={n}
                label={dayChipLabel(n)}
                selected={dayOffset === n || (dayOffset === -1 && date === addDays(n))}
                onPress={() => {
                  setDayOffset(n);
                  setDate(addDays(n));
                }}
              />
            ))}
          </ScrollView>
          <Button label={initial ? 'Enregistrer les modifications' : 'Enregistrer la sortie'} onPress={save} loading={saving} />
          <Text style={styles.credits}>
            Carte © OpenStreetMap · OpenFreeMap · itinéraires FOSSGIS (OSRM). Connexion Internet nécessaire pour tracer.
          </Text>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function MapTool({ icon, label, onPress, busy }: { icon: any; label: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [styles.tool, { opacity: pressed ? 0.7 : 1 }]}
    >
      {busy ? <ActivityIndicator size="small" color={colors.text} /> : <Ionicons name={icon} size={20} color={colors.text} />}
    </Pressable>
  );
}

function Stat({ value, unit }: { value: string; unit: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statUnit}>{unit}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  title: { color: colors.text, fontSize: 20, fontWeight: '800' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  dayRow: { flexDirection: 'row', gap: 8 },
  mapBox: { flex: 1, minHeight: 260, marginHorizontal: spacing.sm, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.card },
  web: { flex: 1, backgroundColor: colors.card },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  overlayText: { color: colors.textMuted, marginTop: 8, textAlign: 'center' },
  tools: { position: 'absolute', right: 10, top: 10, gap: 8 },
  tool: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(27,29,33,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: {
    position: 'absolute',
    left: 12,
    right: 64,
    bottom: 12,
    backgroundColor: 'rgba(27,29,33,0.92)',
    borderRadius: radius.md,
    padding: 10,
  },
  hintText: { color: colors.text, fontSize: 13 },
  busy: {
    position: 'absolute',
    left: 12,
    top: 12,
    backgroundColor: 'rgba(27,29,33,0.92)',
    borderRadius: 16,
    padding: 6,
  },
  panel: { flexGrow: 0, maxHeight: '48%' },
  panelContent: { padding: spacing.md, gap: spacing.sm },
  warn: { color: colors.warning, fontSize: 13 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: 10, alignItems: 'center' },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statUnit: { color: colors.textMuted, fontSize: 12 },
  paceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  paceLabel: { color: colors.textMuted, flex: 1 },
  paceBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  paceValue: { color: colors.text, fontWeight: '700', minWidth: 80, textAlign: 'center' },
  input: {
    backgroundColor: colors.card,
    color: colors.text,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  credits: { color: colors.textDim, fontSize: 11, textAlign: 'center' },
});
