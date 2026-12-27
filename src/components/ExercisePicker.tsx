import React, { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ExerciseDef, ExerciseFilter, kcalFor, MUSCLE_GROUPS, searchExercises } from '../data/exercises';

import { colors, radius, spacing } from '../theme';
import { Chip, Field } from './ui';
import ExerciseGuideSheet from './ExerciseGuideSheet';

interface Props {
  visible: boolean;
  weightKg: number;
  onClose: () => void;
  onPick: (exercise: ExerciseDef) => void;
}

export default function ExercisePicker({ visible, weightKg, onClose, onPick }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ExerciseFilter | null>(null);
  const [guide, setGuide] = useState<string | null>(null);

  const list = useMemo(() => searchExercises(query, filter), [query, filter]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.header}>
          <Text style={styles.title}>Exercices</Text>
          <Pressable onPress={onClose} hitSlop={12} style={styles.close}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        <Text style={styles.subtitle}>
          Dépense estimée pour {weightKg} kg, sur 10 min de séance (repos compris)
        </Text>

        <View style={styles.searchWrap}>
          <Field placeholder="Rechercher (ex. squat, curl…)" value={query} onChangeText={setQuery} autoCorrect={false} />
        </View>

        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="Tous" selected={filter === null} onPress={() => setFilter(null)} />
            <Chip label="CrossFit" selected={filter === 'CrossFit'} onPress={() => setFilter('CrossFit')} />
            {MUSCLE_GROUPS.map((g) => (
              <Chip key={g} label={g} selected={filter === g} onPress={() => setFilter(g)} />
            ))}
          </ScrollView>
        </View>

        <FlatList
          data={list}
          keyExtractor={(e) => e.name}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>Aucun exercice trouvé.</Text>}
          renderItem={({ item }) => {
            const kcal10 = Math.round(kcalFor(item.met, weightKg, 10));
            return (
              <Pressable
                onPress={() => onPick(item)}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
              >
                <View style={styles.rowInfo}>
                  <Text style={styles.name}>{item.name}</Text>
                  <Text style={styles.meta}>
                    {item.group} · {item.equipment}
                    {item.timed ? ' · chrono' : ''}
                    {item.advanced ? ' · avancé' : ''} · MET {item.met}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setGuide(item.name)}
                  hitSlop={8}
                  accessibilityLabel={`Tuto ${item.name}`}
                  style={styles.info}
                >
                  <Ionicons name="information-circle-outline" size={24} color={colors.textMuted} />
                </Pressable>
                <View style={styles.kcal}>
                  <Text style={styles.kcalValue}>≈ {kcal10}</Text>
                  <Text style={styles.kcalUnit}>kcal / 10 min</Text>
                </View>
                <Ionicons name="add-circle-outline" size={24} color={colors.accent} style={styles.add} />
              </Pressable>
            );
          }}
        />
        <Text style={styles.footer}>Valeurs MET : 2024 Adult Compendium of Physical Activities</Text>
      </SafeAreaView>
      <ExerciseGuideSheet name={guide} onClose={() => setGuide(null)} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  title: { color: colors.text, fontSize: 26, fontWeight: '800' },
  close: { padding: 4 },
  subtitle: { color: colors.textMuted, fontSize: 13, paddingHorizontal: spacing.lg, marginTop: 2 },
  searchWrap: { paddingHorizontal: spacing.lg, marginTop: spacing.md },
  chips: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xs },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  rowInfo: { flex: 1, marginRight: spacing.sm },
  name: { color: colors.text, fontSize: 15, fontWeight: '700' },
  meta: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  kcal: { alignItems: 'flex-end' },
  kcalValue: { color: colors.success, fontSize: 16, fontWeight: '800' },
  kcalUnit: { color: colors.textDim, fontSize: 10 },
  add: { marginLeft: spacing.sm },
  info: { marginRight: spacing.sm },
  empty: { color: colors.textDim, fontStyle: 'italic', textAlign: 'center', marginTop: spacing.xl },
  footer: { color: colors.textDim, fontSize: 10, textAlign: 'center', paddingVertical: spacing.sm },
});
