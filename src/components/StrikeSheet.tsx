import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import TechniqueAnimation from './TechniqueAnimation';
import { BoxStrike, GLOSSARY, sides, Stance, STRIKES, strikeLabel } from '../boxing/boxing';
import { STRIKE_ANIMS } from '../boxing/strikeAnims';
import { colors, radius, spacing } from '../theme';

interface Props {
  strike: BoxStrike | null;
  stance: Stance;
  onClose: () => void;
}

/** Fiche d'un coup de boxe : animation 3D et explication de l'aide-mémoire. */
export default function StrikeSheet({ strike, stance, onClose }: Props) {
  const d = strike ? STRIKES[strike] : null;
  const a = strike ? STRIKE_ANIMS[strike] : null;
  const text = strike ? GLOSSARY.find((g) => g.strike === strike)?.text : null;
  const { av, ar } = sides(stance);
  return (
    <Modal visible={!!strike} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={styles.title}>
              {d?.number ? `${d.number} · ` : ''}
              {d?.short}
            </Text>
            {strike ? <Text style={styles.sub}>En termes débutant : {strikeLabel(strike, 'simple', 'display', stance)}</Text> : null}
          </View>
          <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Fermer la fiche">
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        </View>
        {a ? (
          <ScrollView contentContainerStyle={styles.body}>
            <TechniqueAnimation frames={a.anim} limb={a.limb} />
            <Text style={styles.small}>
              Garde {stance === 'gaucher' ? 'de gaucher' : 'orthodoxe'} : membre avant = côté {av}, membre arrière = côté {ar}.
            </Text>
            {text ? (
              <View style={styles.card}>
                <Text style={styles.text}>{text}</Text>
              </View>
            ) : null}
          </ScrollView>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  flex: { flex: 1 },
  title: { color: colors.text, fontSize: 22, fontWeight: '900' },
  sub: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  body: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  small: { color: colors.textDim, fontSize: 11, marginTop: spacing.sm },
  card: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md },
  text: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
});
