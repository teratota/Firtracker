import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import BodyMap from './BodyMap';
import ExerciseAnimation from './ExerciseAnimation';
import { GUIDES } from '../data/exerciseGuides';
import { findExercise } from '../data/exercises';
import { exerciseLevels, MUSCLE_LABELS, musclesFor } from '../data/muscles';
import { colors, radius, spacing } from '../theme';

interface Props {
  name: string | null;
  onClose: () => void;
}

/** Fiche « comment bien faire l'exercice » : muscles travaillés, étapes, erreurs à éviter. */
export default function ExerciseGuideSheet({ name, onClose }: Props) {
  const def = name ? findExercise(name) : undefined;
  const guide = def ? GUIDES[def.name] : undefined;
  const { primary, secondary } = name ? musclesFor(name) : { primary: [], secondary: [] };
  return (
    <Modal visible={!!name} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={2}>
            {def?.name ?? name}
          </Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fermer le tuto">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.body}>
          {def ? (
            <Text style={styles.meta}>
              {def.group} · {def.equipment}
            </Text>
          ) : null}
          {name ? <ExerciseAnimation name={name} height={210} style={{ marginBottom: spacing.md }} credit /> : null}
          <View style={styles.card}>
            <BodyMap levels={name ? exerciseLevels(name) : {}} width={290} legend />
            <View style={styles.tags}>
              {primary.map((m) => (
                <Text key={m} style={[styles.tag, styles.tagMain]}>
                  {MUSCLE_LABELS[m]}
                </Text>
              ))}
              {secondary.map((m) => (
                <Text key={m} style={styles.tag}>
                  {MUSCLE_LABELS[m]}
                </Text>
              ))}
            </View>
          </View>

          {guide ? (
            <>
              <Text style={styles.h}>Comment bien le faire</Text>
              {guide.steps.map((s, i) => (
                <View key={i} style={styles.step}>
                  <Text style={styles.stepNum}>{i + 1}</Text>
                  <Text style={styles.stepText}>{s}</Text>
                </View>
              ))}
              <Text style={styles.h}>Erreurs à éviter</Text>
              {guide.mistakes.map((s, i) => (
                <View key={i} style={styles.step}>
                  <Ionicons name="warning" size={18} color={colors.warning} style={styles.warn} />
                  <Text style={styles.stepText}>{s}</Text>
                </View>
              ))}
              <Text style={styles.tip}>
                💡 Respire : inspire pendant la phase facile, expire pendant l’effort. Arrête si tu ressens une douleur
                articulaire.
              </Text>
            </>
          ) : (
            <Text style={styles.tip}>Pas de fiche pour cet exercice (saisi librement).</Text>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  title: { color: colors.text, fontSize: 22, fontWeight: '800', flex: 1, marginRight: spacing.md },
  body: { padding: spacing.lg, paddingTop: 0, paddingBottom: spacing.xl * 2 },
  meta: { color: colors.textMuted, marginBottom: spacing.md },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, alignItems: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: spacing.sm, gap: 6 },
  tag: {
    color: colors.textMuted,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    fontSize: 12,
    fontWeight: '700',
    overflow: 'hidden',
  },
  tagMain: { color: '#fff', backgroundColor: '#FF5A36' },
  h: { color: colors.text, fontSize: 17, fontWeight: '800', marginTop: spacing.lg, marginBottom: spacing.sm },
  step: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.sm },
  stepNum: {
    color: colors.onAccent,
    backgroundColor: colors.accent,
    width: 24,
    height: 24,
    borderRadius: 12,
    textAlign: 'center',
    lineHeight: 24,
    fontWeight: '900',
    marginRight: spacing.sm,
    overflow: 'hidden',
  },
  warn: { marginRight: spacing.sm, marginTop: 1 },
  stepText: { color: colors.text, fontSize: 15, lineHeight: 21, flex: 1 },
  tip: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: spacing.md },
});
