import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Svg, { Defs, LinearGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Button, Chip, Screen } from '../components/ui';
import { loadRecap, Recap, WeekStats } from '../recap/recap';
import { colors, spacing } from '../theme';

const W = 1080;
const H = 1350;

interface Tile {
  emoji: string;
  label: string;
  value: string;
  sub: string;
  /** Évolution par rapport à la semaine d'avant (texte coloré), ou null. */
  delta: { text: string; good: boolean } | null;
}

const n = (x: number) => Math.round(x).toLocaleString('fr-FR');
const hm = (min: number) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}`;

function delta(cur: number | null, prev: number | null, fmt: (d: number) => string, higherIsBetter = true, minAbs = 0): Tile['delta'] {
  if (cur === null || prev === null) return null;
  const d = cur - prev;
  if (Math.abs(d) <= minAbs) return { text: '= semaine passée', good: true };
  return { text: `${d > 0 ? '+' : '−'}${fmt(Math.abs(d))} vs sem. passée`, good: higherIsBetter ? d > 0 : d < 0 };
}

function tiles(w: WeekStats, p: WeekStats): Tile[] {
  const weightDelta = w.weightStart !== null && w.weightEnd !== null ? w.weightEnd - w.weightStart : null;
  return [
    {
      emoji: '🏋️',
      label: 'Séances',
      value: String(w.workouts),
      sub: w.trainingMin ? `${hm(w.trainingMin)} d'entraînement` : 'aucune cette semaine',
      delta: delta(w.workouts, p.workouts, (d) => String(d)),
    },
    {
      emoji: '💪',
      label: 'Volume soulevé',
      value: w.volumeKg >= 1000 ? `${(w.volumeKg / 1000).toFixed(1).replace('.', ',')} t` : `${n(w.volumeKg)} kg`,
      sub: `${w.sets} séries`,
      delta: w.volumeKg || p.volumeKg ? delta(w.volumeKg, p.volumeKg, (d) => `${n(d)} kg`) : null,
    },
    {
      emoji: '🔥',
      label: 'Calories / jour',
      value: w.avgKcal !== null ? n(w.avgKcal) : '—',
      sub: w.avgKcal !== null ? `objectif ${n(w.targetKcal)} · ${w.loggedDays} j notés` : 'aucun repas noté',
      delta: w.avgKcal !== null ? { text: `${w.avgKcal - w.targetKcal > 0 ? '+' : '−'}${n(Math.abs(w.avgKcal - w.targetKcal))} vs objectif`, good: Math.abs(w.avgKcal - w.targetKcal) <= w.targetKcal * 0.1 } : null,
    },
    {
      emoji: '🥩',
      label: 'Protéines / jour',
      value: w.avgProtein !== null ? `${n(w.avgProtein)} g` : '—',
      sub: 'moyenne des jours notés',
      delta: delta(w.avgProtein, p.avgProtein, (d) => `${n(d)} g`, true, 2),
    },
    {
      emoji: '🌙',
      label: 'Sommeil moyen',
      value: w.avgSleepMin !== null ? hm(w.avgSleepMin) : '—',
      sub: w.avgSleepScore !== null ? `score ${w.avgSleepScore}/100` : 'pas de nuit',
      delta: delta(w.avgSleepMin, p.avgSleepMin, (d) => `${Math.round(d)} min`, true, 5),
    },
    {
      emoji: '👟',
      label: 'Pas / jour',
      value: w.avgSteps !== null ? n(w.avgSteps) : '—',
      sub: 'moyenne',
      delta: delta(w.avgSteps, p.avgSteps, (d) => n(d), true, 100),
    },
    {
      emoji: '💧',
      label: 'Eau / jour',
      value: w.avgWaterMl !== null ? `${(w.avgWaterMl / 1000).toFixed(1).replace('.', ',')} L` : '—',
      sub: 'moyenne',
      delta: delta(w.avgWaterMl, p.avgWaterMl, (d) => `${n(d)} ml`, true, 50),
    },
    {
      emoji: '⚖️',
      label: 'Poids (tendance)',
      value: w.weightEnd !== null ? `${w.weightEnd.toFixed(1).replace('.', ',')} kg` : '—',
      sub: weightDelta !== null ? `${weightDelta > 0 ? '+' : weightDelta < 0 ? '−' : ''}${Math.abs(weightDelta).toFixed(1).replace('.', ',')} kg sur la semaine` : 'pas de pesée',
      delta: null,
    },
  ];
}

/** Image du bilan, entièrement en SVG pour pouvoir l'exporter en PNG. */
function RecapImage({ recap, width, svgRef }: { recap: Recap; width: number; svgRef: React.RefObject<any> }) {
  const list = tiles(recap.week, recap.prev);
  const pad = 56;
  const gap = 28;
  const tw = (W - pad * 2 - gap) / 2;
  const th = 230;
  const top = 290;
  return (
    <Svg ref={svgRef} width={width} height={(width * H) / W} viewBox={`0 0 ${W} ${H}`}>
      <Defs>
        <LinearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#141821" />
          <Stop offset="1" stopColor="#07080B" />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill="url(#bg)" />
      <Rect x={0} y={0} width={W} height={12} fill={colors.accent} />
      <SvgText x={pad} y={120} fill="#FFFFFF" fontSize={64} fontWeight="800">
        Ma semaine
      </SvgText>
      <SvgText x={pad} y={185} fill="#9AA3B2" fontSize={38} fontWeight="600">
        {recap.label}
      </SvgText>
      <SvgText x={W - pad} y={120} fill={colors.accent} fontSize={34} fontWeight="800" textAnchor="end">
        FitTracker
      </SvgText>
      {list.map((t, i) => {
        const x = pad + (i % 2) * (tw + gap);
        const y = top + Math.floor(i / 2) * (th + gap);
        return (
          <React.Fragment key={t.label}>
            <Rect x={x} y={y} width={tw} height={th} rx={36} fill="#1C212C" />
            <SvgText x={x + 32} y={y + 62} fill="#9AA3B2" fontSize={30} fontWeight="600">
              {`${t.emoji}  ${t.label}`}
            </SvgText>
            <SvgText x={x + 32} y={y + 135} fill="#FFFFFF" fontSize={60} fontWeight="800">
              {t.value}
            </SvgText>
            <SvgText x={x + 32} y={y + 178} fill="#7C8596" fontSize={26}>
              {t.sub}
            </SvgText>
            {t.delta ? (
              <SvgText x={x + 32} y={y + 212} fill={t.delta.good ? '#3DDC97' : '#FFB547'} fontSize={25} fontWeight="700">
                {t.delta.text}
              </SvgText>
            ) : null}
          </React.Fragment>
        );
      })}
    </Svg>
  );
}

export default function RecapScreen() {
  const navigation = useNavigation<any>();
  const [offset, setOffset] = useState<0 | -1>(0);
  const [recap, setRecap] = useState<Recap | null>(null);
  const [width, setWidth] = useState(320);
  const [sharing, setSharing] = useState(false);
  const svgRef = useRef<any>(null);

  useFocusEffect(
    useCallback(() => {
      setRecap(null);
      loadRecap(offset).then(setRecap).catch((e) => console.warn('Recap error', e));
    }, [offset])
  );

  const share = () => {
    if (!svgRef.current) return;
    setSharing(true);
    svgRef.current.toDataURL(
      async (base64: string) => {
        try {
          const uri = `${FileSystem.cacheDirectory}bilan-semaine.png`;
          await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
          await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Partager mon bilan' });
        } catch (e) {
          Alert.alert('Partage', `Impossible de partager l'image.\n${String(e)}`);
        } finally {
          setSharing(false);
        }
      },
      { width: W, height: H }
    );
  };

  return (
    <Screen title="Bilan de la semaine" subtitle="Une image à garder ou partager">
      <Pressable onPress={() => navigation.navigate('Dashboard')} style={styles.back} accessibilityLabel="Retour à l'accueil">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Accueil</Text>
      </Pressable>
      <View style={styles.chips}>
        <Chip label="Cette semaine" selected={offset === 0} onPress={() => setOffset(0)} />
        <Chip label="Semaine dernière" selected={offset === -1} onPress={() => setOffset(-1)} />
      </View>
      <View style={styles.frame} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {recap ? <RecapImage recap={recap} width={width} svgRef={svgRef} /> : <ActivityIndicator color={colors.accent} style={styles.loading} />}
      </View>
      <Button label="Partager l'image" onPress={share} loading={sharing} disabled={!recap} style={styles.mt} />
      <Button
        label="Bilan détaillé par le coach IA"
        variant="secondary"
        onPress={() => navigation.navigate('Ai', { section: 'bilan' })}
        style={styles.mt}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  chips: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  frame: { borderRadius: 18, overflow: 'hidden', minHeight: 200 },
  loading: { marginTop: 80 },
  mt: { marginTop: spacing.md },
});
