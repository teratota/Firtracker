import React, { useMemo, useState } from 'react';
import { activePains } from '../pain/store';
import { riskFor, zoneOf } from '../pain/zones';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Storage } from 'expo-sqlite/kv-store';
import { useNavigation } from '@react-navigation/native';
import { homeGymSummary } from '../data/homeGym';
import { Button, Chip } from './ui';
import MusclesSummary from './MusclesSummary';
import { colors, radius, spacing } from '../theme';
import {
  DURATIONS,
  FOCUSES,
  Focus,
  GEARS,
  Gear,
  GeneratedWorkout,
  generateWorkout,
  Goal,
  GOALS,
} from '../workouts/generator';

interface Props {
  visible: boolean;
  onClose: () => void;
  onUse: (w: GeneratedWorkout) => void;
  lastWeight: (name: string) => number | null;
}

const KEY = 'fittracker.generator';
type Prefs = { goal: Goal; focus: Focus; minutes: number; gear: Gear };
const DEFAULT: Prefs = { goal: 'muscle', focus: 'full', minutes: 45, gear: 'salle' };

function readPrefs(): Prefs {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? { ...DEFAULT, ...JSON.parse(raw) } : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/** « Créer ma séance » : 4 choix → une séance complète, modifiable avant de commencer. */
export default function WorkoutGenerator({ visible, onClose, onUse, lastWeight }: Props) {
  const [p, setP] = useState<Prefs>(readPrefs);
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  const navigation = useNavigation<any>();
  const gymSummary = useMemo(() => (visible ? homeGymSummary() : null), [visible]);
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => setP((x) => ({ ...x, [k]: v }));

  // Douleurs en cours : les exercices qui sollicitent la zone sont écartés.
  const pains = useMemo(() => (visible ? activePains() : []), [visible]);
  const w = useMemo(
    () => generateWorkout({ ...p, seed, lastWeight, avoid: pains.length ? (n) => !!riskFor(n, pains) : undefined }),
    [p, seed, lastWeight, gymSummary, pains]
  );
  const exercises = useMemo(() => {
    const m = new Map<string, { n: number; reps: number | null; min: number | null; kg: number | null }>();
    for (const s of w.sets) {
      const cur = m.get(s.exercise_name);
      if (cur) cur.n++;
      else m.set(s.exercise_name, { n: 1, reps: s.reps, min: s.duration_minutes, kg: s.weight_kg });
    }
    return [...m.entries()];
  }, [w]);

  const use = () => {
    try {
      Storage.setItemSync(KEY, JSON.stringify(p));
    } catch {
      // préférence non critique
    }
    onUse(w);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fermer">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.title}>Créer ma séance</Text>
          <View style={{ width: 26 }} />
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.label}>Objectif</Text>
          <View style={styles.goals}>
            {GOALS.map((g) => {
              const on = p.goal === g.key;
              return (
                <Pressable
                  key={g.key}
                  onPress={() => set('goal', g.key)}
                  accessibilityLabel={`Objectif ${g.label}`}
                  style={[styles.goal, on && styles.goalOn]}
                >
                  <Text style={styles.goalEmoji}>{g.emoji}</Text>
                  <Text style={[styles.goalLabel, on && { color: colors.text }]}>{g.label}</Text>
                  <Text style={styles.goalHint}>{g.hint}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Zone travaillée</Text>
          <View style={styles.chips}>
            {FOCUSES.map((f) => (
              <Chip key={f.key} label={f.label} selected={p.focus === f.key} onPress={() => set('focus', f.key)} />
            ))}
          </View>

          <Text style={styles.label}>Durée</Text>
          <View style={styles.chips}>
            {DURATIONS.map((m) => (
              <Chip key={m} label={`${m} min`} selected={p.minutes === m} onPress={() => set('minutes', m)} />
            ))}
          </View>

          <Text style={styles.label}>Matériel</Text>
          <View style={styles.chips}>
            {GEARS.map((g) => (
              <Chip key={g.key} label={g.label} selected={p.gear === g.key} onPress={() => set('gear', g.key)} />
            ))}
          </View>
          {p.gear === 'maison' ? (
            <Pressable
              onPress={() => {
                onClose();
                navigation.navigate('HomeGym');
              }}
              accessibilityLabel="Modifier mon matériel"
              style={styles.gymLink}
            >
              <Text style={styles.gymText}>
                {gymSummary ? `🏠 ${gymSummary}` : '🏠 Aucun matériel renseigné : seulement des exercices au poids du corps.'}
              </Text>
              <Text style={styles.gymEdit}>Modifier mon matériel ›</Text>
            </Pressable>
          ) : null}

          {pains.length ? (
            <Text style={styles.gymText}>
              🩹 Douleur en cours ({pains.map((x) => zoneOf(x.zone).label.toLowerCase()).join(', ')}) : les exercices qui la sollicitent sont écartés.
            </Text>
          ) : null}

          <View style={styles.preview}>
            <View style={styles.previewHead}>
              <Text style={styles.previewTitle}>{w.title}</Text>
              <Pressable
                onPress={() => setSeed((x) => x + 1)}
                hitSlop={10}
                accessibilityLabel="Autre proposition"
                style={styles.shuffle}
              >
                <Ionicons name="shuffle" size={18} color={colors.accent} />
                <Text style={styles.shuffleText}>Autre</Text>
              </Pressable>
            </View>
            {exercises.map(([name, e], i) => (
              <View key={name} style={styles.exRow}>
                <Text style={styles.exNum}>{i + 1}</Text>
                <Text style={styles.exName} numberOfLines={1}>
                  {name}
                </Text>
                <Text style={styles.exScheme}>
                  {e.n} × {e.min ? `${e.min} min` : e.reps}
                  {e.kg ? ` · ${String(e.kg).replace('.', ',')} kg` : ''}
                </Text>
              </View>
            ))}
            <View style={{ marginTop: spacing.md }}>
              <MusclesSummary names={w.sets.map((x) => x.exercise_name)} />
            </View>
            <Text style={styles.note}>
              Tu pourras tout modifier ensuite : charges, répétitions, ajouter ou retirer un exercice.
            </Text>
          </View>
        </ScrollView>
        <View style={styles.footer}>
          <Button label="Utiliser cette séance" onPress={use} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  body: { padding: spacing.lg, paddingTop: 0, paddingBottom: spacing.xl },
  label: { color: colors.text, fontSize: 15, fontWeight: '700', marginTop: spacing.md, marginBottom: spacing.sm },
  goals: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  goal: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  goalOn: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  goalEmoji: { fontSize: 24 },
  goalLabel: { color: colors.textMuted, fontWeight: '800', fontSize: 14, marginTop: 4 },
  goalHint: { color: colors.textDim, fontSize: 11, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  preview: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.lg, marginTop: spacing.lg },
  previewHead: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  previewTitle: { color: colors.text, fontWeight: '800', fontSize: 15, flex: 1 },
  shuffle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  shuffleText: { color: colors.accent, fontWeight: '700', fontSize: 13 },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  exNum: { color: colors.accent, fontWeight: '900', width: 22 },
  exName: { color: colors.text, fontSize: 14, flex: 1 },
  exScheme: { color: colors.textMuted, fontSize: 13, fontWeight: '700', marginLeft: 8 },
  note: { color: colors.textDim, fontSize: 12, marginTop: spacing.md },
  footer: { padding: spacing.lg, paddingTop: spacing.sm },
  gymLink: { backgroundColor: colors.cardAlt, borderRadius: radius.md, padding: 10, marginTop: 8, gap: 4 },
  gymText: { color: colors.textMuted, fontSize: 12 },
  gymEdit: { color: colors.accent, fontWeight: '700', fontSize: 13 },
});
