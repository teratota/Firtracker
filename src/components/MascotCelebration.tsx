import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text } from 'react-native';
import MascotView from './MascotView';
import { currentMascot } from '../mascots';
import { Mood } from '../mascots/reactions';
import { colors, radius, spacing } from '../theme';

interface Celebration {
  mood: Mood;
  title: string;
  text?: string;
  duration?: number;
}

let show: ((c: Celebration) => void) | null = null;

/** Affiche la mascotte en grand pour féliciter (ou consoler) — appelable depuis n'importe quel écran. */
export function celebrate(c: Celebration) {
  show?.(c);
}

/** À monter une fois, au-dessus de la navigation. */
export function MascotCelebrationHost() {
  const [current, setCurrent] = useState<(Celebration & { id: number }) | null>(null);
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    show = (c) => setCurrent({ ...c, id: Date.now() });
    return () => {
      show = null;
    };
  }, []);

  useEffect(() => {
    if (!current) return;
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }).start();
    const t = setTimeout(() => setCurrent(null), current.duration ?? 3400);
    return () => clearTimeout(t);
  }, [current, pop]);

  if (!current) return null;
  const mascot = currentMascot();
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => setCurrent(null)}>
      <Pressable style={styles.backdrop} onPress={() => setCurrent(null)}>
        <Animated.View
          style={[
            styles.card,
            { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] },
          ]}
        >
          <MascotView key={current.id} mascot={mascot} mood={current.mood} size={170} color={colors.accent} />
          <Text style={styles.title}>{current.title}</Text>
          {current.text ? <Text style={styles.text}>{current.text}</Text> : null}
          <Text style={styles.hint}>Touchez pour fermer</Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  card: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: spacing.lg,
  },
  title: { color: colors.text, fontSize: 20, fontWeight: '900', textAlign: 'center', marginTop: spacing.sm },
  text: { color: colors.textMuted, fontSize: 14, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  hint: { color: colors.textDim, fontSize: 11, marginTop: spacing.md },
});
