import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import TechniqueAnimation from './TechniqueAnimation';
import { CATEGORY_LABELS, MartialId, TECHNIQUES } from '../martial/techniques';
import { sides, Stance } from '../boxing/boxing';
import { colors, radius, spacing } from '../theme';

const LEVEL_LABELS = { debutant: 'Débutant', intermediaire: 'Intermédiaire', avance: 'Avancé' };

interface Props {
  id: MartialId | null;
  stance: Stance;
  onClose: () => void;
}

/** Fiche wiki d'une technique de karaté ou de kung-fu : nom, idéogrammes, animation, étapes, erreurs. */
export default function TechniqueSheet({ id, stance, onClose }: Props) {
  const t = id ? TECHNIQUES[id] : null;
  const { av, ar } = sides(stance);
  const side = (s: string) => s.replace('{av}', av).replace('{ar}', ar);
  return (
    <Modal visible={!!t} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={styles.title} numberOfLines={2}>
              {t?.name}
            </Text>
            <Text style={styles.native}>{t?.native}</Text>
          </View>
          <Pressable onPress={() => t && Speech.speak(t.say, { language: 'fr-FR', rate: 0.9 })} hitSlop={10} style={styles.iconBtn} accessibilityLabel="Écouter le nom">
            <Ionicons name="volume-high" size={22} color={colors.accent} />
          </Pressable>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fermer la fiche">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        {t ? (
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.meaning}>« {t.meaning} »</Text>
            <View style={styles.tags}>
              <Tag label={t.discipline === 'karate' ? '🥋 Karaté' : '🐉 Kung-fu'} />
              <Tag label={t.style} />
              <Tag label={CATEGORY_LABELS[t.category]} />
              <Tag label={LEVEL_LABELS[t.level]} />
            </View>

            <TechniqueAnimation frames={t.anim} limb={t.limb} />
            <Text style={styles.small}>
              Glisse le doigt sur l’animation pour tourner autour. La ligne pointillée montre la direction de la cible. Membre avant = côté {av} pour un {stance}, membre arrière = côté {ar}.
            </Text>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>En bref</Text>
              <Text style={styles.text}>{t.summary}</Text>
              <Text style={[styles.text, styles.mtXs]}>
                <Text style={styles.bold}>Cible : </Text>
                {t.target}
              </Text>
              <Text style={[styles.text, styles.mtXs]}>
                <Text style={styles.bold}>Au sac, le coach dit : </Text>« {t.name} » ou, en termes débutant, « {side(t.plain)} »
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Étapes</Text>
              {t.steps.map((s, i) => (
                <View key={i} style={styles.row}>
                  <Text style={styles.num}>{i + 1}</Text>
                  <Text style={[styles.text, styles.flex]}>{s}</Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Points clés</Text>
              {t.keys.map((s, i) => (
                <View key={i} style={styles.row}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.success} style={styles.icon} />
                  <Text style={[styles.text, styles.flex]}>{s}</Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Erreurs fréquentes</Text>
              {t.errors.map((s, i) => (
                <View key={i} style={styles.row}>
                  <Ionicons name="close-circle" size={16} color={colors.danger} style={styles.icon} />
                  <Text style={[styles.text, styles.flex]}>{s}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

function Tag({ label }: { label: string }) {
  return (
    <View style={styles.tag}>
      <Text style={styles.tagText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  flex: { flex: 1 },
  title: { color: colors.text, fontSize: 22, fontWeight: '900' },
  native: { color: colors.textMuted, fontSize: 16, marginTop: 2 },
  iconBtn: { padding: 4 },
  body: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  meaning: { color: colors.textMuted, fontStyle: 'italic', fontSize: 14 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: spacing.md },
  tag: { backgroundColor: colors.cardAlt, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  tagText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  small: { color: colors.textDim, fontSize: 11, marginTop: spacing.sm },
  card: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md },
  cardTitle: { color: colors.text, fontWeight: '800', fontSize: 15, marginBottom: 6 },
  text: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  bold: { color: colors.text, fontWeight: '700' },
  mtXs: { marginTop: spacing.xs },
  row: { flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'flex-start' },
  num: { color: colors.accent, fontWeight: '900', width: 16, fontSize: 14, lineHeight: 20 },
  icon: { marginTop: 2 },
});
