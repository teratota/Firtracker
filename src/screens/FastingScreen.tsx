import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Svg, { Circle } from 'react-native-svg';
import { Button, Card, Chip, EmptyText, Screen, SectionTitle } from '../components/ui';
import { celebrate } from '../components/MascotCelebration';
import { currentFast, deleteFast, endFast, Fast, fastHistory, fastHours, PRESETS, STAGES, startFast } from '../fasting/fasting';
import { colors, radius, spacing } from '../theme';
import { formatShortDate } from '../utils/format';

const fmtHM = (h: number) => `${Math.floor(h)} h ${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
const clock = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
};

function Ring({ pct, size = 220 }: { pct: number; size?: number }) {
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.cardAlt} strokeWidth={stroke} fill="none" />
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        stroke={pct >= 1 ? colors.success : colors.accent}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${c * Math.min(pct, 1)} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </Svg>
  );
}

export default function FastingScreen() {
  const navigation = useNavigation<any>();
  const [fast, setFast] = useState<Fast | null>(null);
  const [history, setHistory] = useState<Fast[]>([]);
  const [target, setTarget] = useState(16);
  const [ago, setAgo] = useState(0);
  const [now, setNow] = useState(Date.now());

  const reload = useCallback(async () => {
    const [f, h] = await Promise.all([currentFast(), fastHistory()]);
    setFast(f);
    setHistory(h);
    if (h[0]) setTarget(h[0].target_h);
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload().catch(() => undefined);
    }, [reload])
  );

  useEffect(() => {
    if (!fast) return;
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [fast]);

  const start = async () => {
    await startFast(target, new Date(Date.now() - ago * 3600000));
    setAgo(0);
    setNow(Date.now());
    await reload();
  };

  const stop = () => {
    if (!fast) return;
    const h = fastHours(fast);
    const ok = h >= fast.target_h;
    Alert.alert(ok ? 'Terminer le jeûne ?' : 'Arrêter avant l’objectif ?', `${fmtHM(h)} sur ${fast.target_h} h`, [
      { text: 'Continuer', style: 'cancel' },
      {
        text: 'Terminer',
        onPress: async () => {
          await endFast(fast.id);
          if (ok) celebrate({ mood: 'joie', title: `Jeûne de ${fmtHM(h)} réussi ! 🎉`, text: 'Romps-le avec un repas équilibré et un grand verre d’eau.' });
          await reload();
        },
      },
    ]);
  };

  const h = fast ? fastHours(fast, now) : 0;
  const pct = fast ? h / fast.target_h : 0;
  const end = fast ? new Date(new Date(fast.start_time).getTime() + fast.target_h * 3600000) : null;
  const stage = [...STAGES].reverse().find((s) => h >= s.h) ?? STAGES[0];
  const done = history.filter((f) => fastHours(f) >= f.target_h).length;
  const avg = history.length ? history.reduce((t, f) => t + fastHours(f), 0) / history.length : 0;

  return (
    <Screen title="Jeûne intermittent" subtitle="Minuteur, étapes et historique">
      <Pressable onPress={() => navigation.navigate('Nutrition')} style={styles.back} accessibilityLabel="Retour à la nutrition">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Nutrition</Text>
      </Pressable>

      <Card>
        {fast ? (
          <>
            <View style={styles.ringBox}>
              <Ring pct={pct} />
              <View style={styles.ringText}>
                <Text style={styles.small}>{pct >= 1 ? 'Objectif atteint 🎉' : 'Jeûne en cours'}</Text>
                <Text style={styles.big}>{fmtHM(h)}</Text>
                <Text style={styles.muted}>sur {fast.target_h} h</Text>
              </View>
            </View>
            <Text style={styles.stage}>
              {stage.emoji} {stage.label}
            </Text>
            <Text style={[styles.muted, styles.center]}>
              Début {clock(fast.start_time)} · fin prévue {end ? clock(end.toISOString()) : ''}
              {end && end.getDate() !== new Date().getDate() ? ' (demain)' : ''}
            </Text>
            <Button label={pct >= 1 ? 'Terminer le jeûne' : 'Arrêter'} variant={pct >= 1 ? 'primary' : 'secondary'} onPress={stop} style={styles.mt} />
          </>
        ) : (
          <>
            <Text style={styles.title}>Choisis ton rythme</Text>
            <View style={[styles.chips, styles.mt]}>
              {PRESETS.map((p) => (
                <Chip key={p.h} label={`${p.label} · ${p.desc}`} selected={target === p.h} onPress={() => setTarget(p.h)} />
              ))}
            </View>
            <Text style={[styles.muted, styles.mt]}>Dernier repas terminé</Text>
            <View style={[styles.chips, styles.mt]}>
              {[0, 1, 2, 3].map((a) => (
                <Chip key={a} label={a === 0 ? 'Maintenant' : `Il y a ${a} h`} selected={ago === a} onPress={() => setAgo(a)} />
              ))}
            </View>
            <Button label={`▶️ Démarrer un jeûne de ${target} h`} onPress={start} style={styles.mt} />
            <Text style={styles.small}>Une notification te prévient à la fin. Pendant le jeûne : eau, thé et café sans sucre.</Text>
          </>
        )}
      </Card>

      <SectionTitle>Étapes indicatives</SectionTitle>
      <Card>
        {STAGES.map((s) => (
          <View key={s.h} style={styles.stageRow}>
            <Text style={[styles.stageEmoji, fast && h < s.h && styles.dim]}>{s.emoji}</Text>
            <Text style={[styles.muted, styles.flex]}>{s.label}</Text>
            <Text style={styles.stageH}>{s.h} h</Text>
          </View>
        ))}
        <Text style={styles.small}>
          Repères généraux, très variables d’une personne à l’autre. Le jeûne est déconseillé pendant la grossesse, en cas de diabète
          traité ou de troubles alimentaires : demande l’avis d’un médecin.
        </Text>
      </Card>

      <SectionTitle>Historique</SectionTitle>
      <Card>
        {history.length ? (
          <>
            <Text style={styles.muted}>
              {done}/{history.length} objectifs atteints · moyenne {fmtHM(avg)}
            </Text>
            {history.slice(0, 14).map((f) => {
              const fh = fastHours(f);
              return (
                <Pressable
                  key={f.id}
                  style={styles.hRow}
                  onLongPress={() =>
                    Alert.alert('Supprimer ce jeûne ?', formatShortDate(f.start_time.slice(0, 10)), [
                      { text: 'Annuler', style: 'cancel' },
                      { text: 'Supprimer', style: 'destructive', onPress: () => deleteFast(f.id).then(reload) },
                    ])
                  }
                >
                  <Text style={styles.hIcon}>{fh >= f.target_h ? '✅' : '⏹️'}</Text>
                  <Text style={[styles.muted, styles.flex]}>{formatShortDate(f.start_time.slice(0, 10))}</Text>
                  <Text style={styles.hVal}>
                    {fmtHM(fh)} / {f.target_h} h
                  </Text>
                </Pressable>
              );
            })}
          </>
        ) : (
          <EmptyText>Aucun jeûne terminé pour l’instant.</EmptyText>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  muted: { color: colors.textMuted, fontSize: 13 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 8 },
  center: { textAlign: 'center' },
  mt: { marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ringBox: { alignItems: 'center', justifyContent: 'center' },
  ringText: { position: 'absolute', alignItems: 'center' },
  big: { color: colors.text, fontSize: 34, fontWeight: '800' },
  stage: { color: colors.text, fontWeight: '700', textAlign: 'center', marginTop: spacing.md, fontSize: 15 },
  stageRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 },
  stageEmoji: { fontSize: 20 },
  dim: { opacity: 0.3 },
  stageH: { color: colors.textMuted, fontWeight: '700' },
  hRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  hIcon: { fontSize: 16 },
  hVal: { color: colors.text, fontWeight: '700' },
});
