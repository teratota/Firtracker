import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import MascotView from './MascotView';
import { resolveMascot } from '../mascots';
import { colors } from '../theme';

const MIN_DURATION = 2600; // ≈ 2 répétitions complètes

interface Props {
  /** L'appli est prête (base de données initialisée). */
  ready: boolean;
  onDone: () => void;
}

/** Écran de démarrage : Hali soulève son haltère pendant le chargement, puis l'écran s'efface. */
export default function StartupSplash({ ready, onDone }: Props) {
  const [minElapsed, setMinElapsed] = useState(false);
  const [reps, setReps] = useState(0);
  const [mascot] = useState(() => resolveMascot());
  const fade = useRef(new Animated.Value(1)).current;
  const intro = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(intro, { toValue: 1, duration: 450, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
    const t = setTimeout(() => setMinElapsed(true), MIN_DURATION);
    return () => clearTimeout(t);
  }, [intro]);

  useEffect(() => {
    if (!ready || !minElapsed) return;
    Animated.timing(fade, { toValue: 0, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(
      ({ finished }) => finished && onDone()
    );
  }, [ready, minElapsed, fade, onDone]);

  const onRep = useCallback(
    (n: number) => {
      setReps(n);
      pop.setValue(1.35);
      Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }).start();
    },
    [pop]
  );

  const introScale = intro.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.root, { opacity: fade }]}>
      <Animated.View style={{ opacity: intro, transform: [{ scale: introScale }] }}>
        <MascotView mascot={mascot} color={colors.accent} size={230} onRep={onRep} />
      </Animated.View>
      <View style={styles.repRow}>
        <Animated.Text style={[styles.rep, { transform: [{ scale: pop }] }]}>{reps > 0 ? `×${reps}` : ' '}</Animated.Text>
      </View>
      <Text style={styles.brand}>FitTracker</Text>
      <Text style={styles.tagline}>{ready ? 'C’est parti !' : 'Échauffement en cours…'}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  repRow: { height: 40, justifyContent: 'center' },
  rep: { color: colors.accent, fontSize: 26, fontWeight: '900' },
  brand: { color: colors.text, fontSize: 34, fontWeight: '900', letterSpacing: 0.5 },
  tagline: { color: colors.textMuted, fontSize: 15, marginTop: 6 },
});
