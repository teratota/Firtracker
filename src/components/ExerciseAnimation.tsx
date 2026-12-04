import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View, ViewStyle, StyleProp } from 'react-native';
import { EXERCISE_FRAMES } from '../data/exerciseMedia';
import { findExercise } from '../data/exercises';
import { colors, radius } from '../theme';

interface Props {
  name: string;
  height?: number;
  style?: StyleProp<ViewStyle>;
  /** Mention de la source des images. */
  credit?: boolean;
}

/** Démonstration de l'exercice : position de départ ↔ position d'arrivée, en fondu enchaîné continu. */
export default function ExerciseAnimation({ name, height = 200, style, credit }: Props) {
  const def = findExercise(name);
  const frames = def ? EXERCISE_FRAMES[def.name] : undefined;
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!frames) return;
    t.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(700),
        Animated.timing(t, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(700),
        Animated.timing(t, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [frames, t]);

  if (!frames) {
    return (
      <View style={[styles.box, styles.empty, { height }, style]}>
        <Text style={styles.emptyEmoji}>🏃</Text>
        <Text style={styles.emptyText}>Pas d’animation pour cet exercice : suis les étapes du tuto.</Text>
      </View>
    );
  }
  return (
    <View style={style}>
      <View style={[styles.box, { height }]}>
        <Image source={frames[0]} style={styles.img} resizeMode="cover" />
        <Animated.Image source={frames[1]} style={[styles.img, { opacity: t }]} resizeMode="cover" />
        <View style={styles.badge}>
          <Animated.Text style={[styles.badgeText, { opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] }) }]}>
            Départ
          </Animated.Text>
          <Animated.Text style={[styles.badgeText, styles.abs, { opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] }) }]}>
            Arrivée
          </Animated.Text>
        </View>
      </View>
      {credit ? <Text style={styles.credit}>Images : Free Exercise DB (domaine public)</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.cardAlt },
  img: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  badge: {
    position: 'absolute',
    left: 10,
    top: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
    minWidth: 70,
    alignItems: 'center',
  },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  abs: { position: 'absolute', top: 3 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 16 },
  emptyEmoji: { fontSize: 40 },
  emptyText: { color: colors.textMuted, textAlign: 'center', marginTop: 6, fontSize: 13 },
  credit: { color: colors.textDim, fontSize: 10, marginTop: 4, textAlign: 'right' },
});
