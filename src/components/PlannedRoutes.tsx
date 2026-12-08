import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Polyline } from 'react-native-svg';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Card, SectionTitle } from './ui';
import RoutePlanner, { ACTIVITY_INFO, formatDuration, RouteActivity } from './RoutePlanner';
import { deletePlannedRoute, getPlannedRoutes, PlannedRoute, setPlannedRouteDone } from '../db/database';
import { formatShortDate, todayISO } from '../utils/format';
import { celebrateNewBadges } from '../motivation/achievements';
import { colors, radius, spacing } from '../theme';

function parseGeom(r: PlannedRoute): number[][] {
  try {
    const g = JSON.parse(r.geometry_json);
    return Array.isArray(g) ? g : [];
  } catch {
    return [];
  }
}

/** Petite vignette du tracé (hors-ligne, sans fond de carte). */
function RouteThumb({ geom, color }: { geom: number[][]; color: string }) {
  const S = 56;
  if (geom.length < 2) return <View style={[styles.thumb, { width: S, height: S }]} />;
  // Projection simple : longitude corrigée par cos(latitude).
  const lat0 = (geom[0][1] * Math.PI) / 180;
  const pts = geom.map(([x, y]) => [x * Math.cos(lat0), y]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const pad = 6;
  const k = (S - pad * 2) / span;
  const ox = (S - (maxX - minX) * k) / 2;
  const oy = (S - (maxY - minY) * k) / 2;
  const step = Math.max(1, Math.floor(pts.length / 200));
  const proj = pts
    .filter((_, i) => i % step === 0 || i === pts.length - 1)
    .map(([x, y]) => [ox + (x - minX) * k, S - (oy + (y - minY) * k)]);
  const s = proj[0];
  return (
    <Svg width={S} height={S} style={styles.thumb}>
      <Polyline
        points={proj.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')}
        fill="none"
        stroke={color}
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Circle cx={s[0]} cy={s[1]} r={3.5} fill="#1E9E4A" stroke="#fff" strokeWidth={1} />
    </Svg>
  );
}

function toGpx(r: PlannedRoute): string {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const pts = parseGeom(r)
    .map(([lon, lat]) => `      <trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"/>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="FitTracker" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(r.name)}</name></metadata>
  <trk>
    <name>${esc(r.name)}</name>
    <type>${r.activity === 'velo' ? 'cycling' : 'running'}</type>
    <trkseg>
${pts}
    </trkseg>
  </trk>
</gpx>
`;
}

async function exportGpx(r: PlannedRoute) {
  try {
    const safe = r.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '') || 'sortie';
    const uri = `${FileSystem.cacheDirectory}${safe}.gpx`;
    await FileSystem.writeAsStringAsync(uri, toGpx(r));
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'application/gpx+xml', dialogTitle: 'Exporter le tracé (GPX)' });
    } else {
      Alert.alert('Export', 'Le partage de fichiers est indisponible sur cet appareil.');
    }
  } catch {
    Alert.alert('Export', "Le fichier GPX n'a pas pu être créé.");
  }
}

/** Section « Sorties course & vélo » de l'écran Séances : bouton de planification + liste. */
export default function PlannedRoutes() {
  const [routes, setRoutes] = useState<PlannedRoute[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PlannedRoute | null>(null);

  const load = useCallback(() => {
    getPlannedRoutes()
      .then(setRoutes)
      .catch(() => setRoutes([]));
  }, []);
  useFocusEffect(load);

  const openNew = () => {
    setEditing(null);
    setOpen(true);
  };

  const actions = (r: PlannedRoute) =>
    Alert.alert(r.name, `${r.distance_km.toFixed(1).replace('.', ',')} km · ${formatShortDate(r.date)}`, [
      { text: 'Modifier le tracé', onPress: () => { setEditing(r); setOpen(true); } },
      { text: 'Exporter en GPX', onPress: () => exportGpx(r) },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () => deletePlannedRoute(r.id).then(load),
      },
      { text: 'Fermer', style: 'cancel' },
    ]);

  const today = todayISO();

  return (
    <>
      <SectionTitle>Sorties course & vélo</SectionTitle>
      <Pressable
        onPress={openNew}
        accessibilityLabel="Planifier une sortie"
        style={({ pressed }) => [styles.planBtn, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Text style={styles.planEmoji}>🗺️</Text>
        <View style={styles.flex}>
          <Text style={styles.planTitle}>Planifier une sortie</Text>
          <Text style={styles.planSub}>Trace ton parcours sur la carte : distance, durée, export GPX</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.text} />
      </Pressable>

      {routes.length > 0 ? (
        <Card>
          {routes.map((r, i) => {
            const a = ACTIVITY_INFO[(r.activity as RouteActivity) ?? 'course'] ?? ACTIVITY_INFO.course;
            const late = !r.done && r.date < today;
            return (
              <Pressable
                key={r.id}
                onPress={() => { setEditing(r); setOpen(true); }}
                onLongPress={() => actions(r)}
                accessibilityLabel={`Sortie ${r.name}`}
                style={[styles.row, i > 0 && styles.rowBorder, r.done ? styles.rowDone : null]}
              >
                <RouteThumb geom={parseGeom(r)} color={a.color} />
                <View style={styles.flex}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {r.name}
                  </Text>
                  <Text style={styles.rowSub}>
                    {a.emoji} {r.distance_km.toFixed(1).replace('.', ',')} km
                    {r.duration_min ? ` · ~${formatDuration(r.duration_min)}` : ''} ·{' '}
                    <Text style={late ? styles.late : undefined}>{formatShortDate(r.date)}</Text>
                  </Text>
                </View>
                <Pressable
                  onPress={() => setPlannedRouteDone(r.id, !r.done).then(() => { load(); if (!r.done) celebrateNewBadges().catch(() => undefined); })}
                  hitSlop={10}
                  accessibilityLabel={r.done ? 'Marquer comme à faire' : 'Marquer comme faite'}
                >
                  <Ionicons
                    name={r.done ? 'checkmark-circle' : 'ellipse-outline'}
                    size={26}
                    color={r.done ? colors.success : colors.textDim}
                  />
                </Pressable>
                <Pressable onPress={() => actions(r)} hitSlop={10} accessibilityLabel="Plus d'actions">
                  <Ionicons name="ellipsis-vertical" size={20} color={colors.textMuted} />
                </Pressable>
              </Pressable>
            );
          })}
        </Card>
      ) : null}

      <RoutePlanner
        visible={open}
        initial={editing}
        onClose={() => setOpen(false)}
        onSaved={() => {
          setOpen(false);
          load();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  planBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  planEmoji: { fontSize: 30 },
  planTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  planSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8 },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rowDone: { opacity: 0.55 },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  rowSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  late: { color: colors.warning },
  thumb: { backgroundColor: colors.background, borderRadius: radius.sm },
});
