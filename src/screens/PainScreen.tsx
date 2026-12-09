import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import BodyMap from '../components/BodyMap';
import { Button, Card, Chip, EmptyText, Field, Screen, SectionTitle } from '../components/ui';
import { EXERCISES } from '../data/exercises';
import { readPains, savePains } from '../pain/store';
import { LEVELS, Pain, painLevels, PainZone, riskFor, ZONES, zoneOf } from '../pain/zones';
import { colors, radius, spacing } from '../theme';
import { formatShortDate, todayISO } from '../utils/format';

/** Journal des douleurs : les exercices qui sollicitent une zone douloureuse sont écartés. */
export default function PainScreen() {
  const navigation = useNavigation<any>();
  const [list, setList] = useState<Pain[]>([]);
  const [zone, setZone] = useState<PainZone | null>(null);
  const [level, setLevel] = useState<1 | 2 | 3>(2);
  const [note, setNote] = useState('');
  const [width, setWidth] = useState(300);

  useFocusEffect(
    useCallback(() => {
      setList(readPains());
    }, [])
  );

  const active = list.filter((p) => !p.healed);
  const healed = list.filter((p) => p.healed).slice(-8).reverse();
  const avoided = useMemo(() => EXERCISES.filter((e) => riskFor(e.name, active)).map((e) => e.name), [active]);

  const update = (next: Pain[]) => {
    setList(next);
    savePains(next);
  };

  const add = () => {
    if (!zone) return;
    const p: Pain = { id: `${Date.now()}`, zone, level, since: todayISO(), healed: null, note: note.trim() || null };
    update([...list.filter((x) => x.healed || x.zone !== zone), p]);
    setZone(null);
    setNote('');
    if (level === 3)
      Alert.alert('Douleur forte', 'Mets la zone au repos. Si la douleur dure plus de quelques jours ou gonfle, consulte un médecin ou un kiné.');
  };

  const heal = (p: Pain) => update(list.map((x) => (x.id === p.id ? { ...x, healed: todayISO() } : x)));
  const remove = (p: Pain) => update(list.filter((x) => x.id !== p.id));

  return (
    <Screen title="Douleurs" subtitle="Pour adapter tes séances le temps de guérir">
      <Pressable onPress={() => navigation.navigate('Workouts')} style={styles.back} accessibilityLabel="Retour aux séances">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Séances</Text>
      </Pressable>

      {active.length ? (
        <>
          <SectionTitle>En cours</SectionTitle>
          <Card>
            <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
              <BodyMap levels={painLevels(active)} width={Math.min(320, width)} />
            </View>
            {active.map((p) => (
              <View key={p.id} style={styles.item}>
                <Text style={styles.emoji}>{zoneOf(p.zone).emoji}</Text>
                <View style={styles.flex}>
                  <Text style={styles.title}>
                    {zoneOf(p.zone).label} · {LEVELS[p.level - 1].label}
                  </Text>
                  <Text style={styles.small}>
                    Depuis le {formatShortDate(p.since)}
                    {p.note ? ` · ${p.note}` : ''}
                  </Text>
                </View>
                <Button label="Guéri" small variant="secondary" onPress={() => heal(p)} />
              </View>
            ))}
            <Text style={styles.small}>
              {avoided.length} exercice{avoided.length > 1 ? 's' : ''} écarté{avoided.length > 1 ? 's' : ''} du générateur et signalé
              {avoided.length > 1 ? 's' : ''} dans tes séances : {avoided.slice(0, 8).join(', ')}
              {avoided.length > 8 ? '…' : ''}. Le coach IA le sait aussi.
            </Text>
          </Card>
        </>
      ) : null}

      <SectionTitle>Noter une douleur</SectionTitle>
      <Card>
        <View style={styles.chips}>
          {ZONES.map((z) => (
            <Chip key={z.id} label={`${z.emoji} ${z.label}`} selected={zone === z.id} onPress={() => setZone(zone === z.id ? null : z.id)} />
          ))}
        </View>
        {zone ? (
          <>
            <Text style={styles.label}>Intensité</Text>
            <View style={styles.chips}>
              {LEVELS.map((l) => (
                <Chip key={l.v} label={l.label} selected={level === l.v} onPress={() => setLevel(l.v)} />
              ))}
            </View>
            <Text style={styles.small}>{LEVELS[level - 1].hint}</Text>
            <Field label="Note (optionnel)" placeholder="Ex. après le squat, côté droit" value={note} onChangeText={setNote} containerStyle={styles.mt} />
            <Button label="Enregistrer" onPress={add} style={styles.mt} />
          </>
        ) : (
          <Text style={styles.small}>Choisis la zone qui fait mal.</Text>
        )}
      </Card>

      {healed.length ? (
        <>
          <SectionTitle right={<Text style={styles.hint}>Appui long = effacer</Text>}>Historique</SectionTitle>
          {healed.map((p) => (
            <Pressable key={p.id} onLongPress={() => remove(p)} delayLongPress={400} style={styles.histRow}>
              <Text style={styles.small}>
                {zoneOf(p.zone).emoji} {zoneOf(p.zone).label} · {formatShortDate(p.since)} → {formatShortDate(p.healed!)}
                {p.note ? ` · ${p.note}` : ''}
              </Text>
            </Pressable>
          ))}
        </>
      ) : active.length ? null : (
        <EmptyText>Aucune douleur notée. Tant mieux !</EmptyText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  flex: { flex: 1 },
  mt: { marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '600', marginTop: spacing.md, marginBottom: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  emoji: { fontSize: 24 },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  small: { color: colors.textDim, fontSize: 12, marginTop: 4 },
  hint: { color: colors.textDim, fontSize: 11 },
  histRow: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.sm, marginBottom: 6 },
});
