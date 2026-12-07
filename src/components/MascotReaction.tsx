import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Mascot from './Mascot';
import { Drawing } from './MascotDrawing';
import { MascotDef } from '../mascots';
import { Mood } from '../mascots/reactions';

interface Props {
  mascot: MascotDef;
  mood: Mood;
  size: number;
  color: string;
  /** Nombre de cycles de réaction avant de se calmer (puis respiration lente). */
  cycles?: number;
}

/** Tempo d'un cycle : [aller, maintien, retour, pause] (ms). */
const TEMPO: Record<Mood, [number, number, number, number]> = {
  joie: [240, 40, 240, 60],
  content: [280, 160, 300, 260],
  bof: [620, 260, 620, 200],
  beurk: [80, 0, 80, 0],
  fatigue: [900, 500, 900, 400],
  dodo: [1400, 300, 1400, 300],
};
const CYCLES: Record<Mood, number> = { joie: 6, content: 3, bof: 3, beurk: 10, fatigue: 3, dodo: 4 };
const FX: Record<Mood, string[]> = {
  joie: ['💚', '✨', '⭐'],
  content: ['👍'],
  bof: ['🤔'],
  beurk: ['🤢', '💦'],
  fatigue: ['🥱'],
  dodo: ['💤', '🌙', '⭐'],
};

/**
 * La mascotte réagit : saute de joie, approuve, hésite ou recule dégoûtée.
 * Ensuite elle « respire » doucement pour rester vivante sans fatiguer l'œil.
 */
export default function MascotReaction({ mascot, mood, size: s, color, cycles }: Props) {
  const xml = useMemo(() => (mascot.svg ? mascot.svg() : null), [mascot]);
  const p = useRef(new Animated.Value(0)).current;
  const side = useRef(new Animated.Value(1)).current;
  const fx = useRef(new Animated.Value(0)).current;
  const breath = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let stopped = false;
    let n = 0;
    const total = cycles ?? CYCLES[mood];
    const [up, hold, down, rest] = TEMPO[mood];
    p.setValue(0);
    fx.setValue(0);
    breath.setValue(0);
    Animated.timing(fx, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    const cycle = () => {
      if (stopped) return;
      side.setValue(n % 2 === 0 ? 1 : -1);
      Animated.sequence([
        Animated.timing(p, {
          toValue: 1,
          duration: up,
          easing: mood === 'joie' ? Easing.out(Easing.quad) : Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(hold),
        Animated.timing(p, {
          toValue: 0,
          duration: down,
          easing: mood === 'joie' ? Easing.in(Easing.quad) : Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(rest),
      ]).start(({ finished }) => {
        if (!finished || stopped) return;
        n += 1;
        if (n < total) cycle();
        else
          Animated.loop(
            Animated.sequence([
              Animated.timing(breath, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
              Animated.timing(breath, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            ]),
            { iterations: 2 }
          ).start();
      });
    };
    cycle();
    return () => {
      stopped = true;
      p.stopAnimation();
      fx.stopAnimation();
      breath.stopAnimation();
    };
  }, [mood, cycles, p, side, fx, breath]);

  const signed = Animated.multiply(p, side);
  const breathe = { scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] }) };
  let transform: any[];
  let origin = '50% 95%';
  switch (mood) {
    case 'joie': // sauts avec pirouette
      transform = [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -0.16 * s] }) },
        { rotate: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-9deg', '0deg', '9deg'] }) },
        { scaleY: p.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0.9, 1, 1.04] }) },
        { scaleX: p.interpolate({ inputRange: [0, 0.12, 1], outputRange: [1.08, 1, 0.98] }) },
        breathe,
      ];
      break;
    case 'content': // hochement de tête approbateur
      origin = '50% 80%';
      transform = [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, 0.03 * s] }) },
        { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-6deg'] }) },
        breathe,
      ];
      break;
    case 'bof': // tête penchée, hésitation
      transform = [
        { rotate: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-10deg', '0deg', '10deg'] }) },
        { translateX: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: [-0.03 * s, 0, 0.03 * s] }) },
        { scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) },
        breathe,
      ];
      break;
    case 'beurk': // « non non non » + recul
      origin = '50% 70%';
      transform = [
        { translateX: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: [-0.045 * s, 0, 0.045 * s] }) },
        { rotate: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-4deg', '0deg', '4deg'] }) },
        { scale: fx.interpolate({ inputRange: [0, 0.3, 1], outputRange: [1, 0.9, 0.94] }) },
        breathe,
      ];
      break;
    case 'fatigue': // bâillement : s'affaisse lentement, tête qui tombe
      origin = '50% 95%';
      transform = [
        { scaleY: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.93] }) },
        { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '7deg'] }) },
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, 0.02 * s] }) },
        breathe,
      ];
      break;
    case 'dodo': // balancement lent, comme bercé
      origin = '50% 90%';
      transform = [
        { rotate: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-5deg', '0deg', '5deg'] }) },
        { scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) },
        breathe,
      ];
      break;
  }

  const emojis = FX[mood];
  return (
    <View style={{ width: s, height: s * 1.06 }}>
      <Animated.View
        style={{ width: s, height: s, transformOrigin: origin, transform, opacity: mood === 'beurk' ? 0.96 : mood === 'dodo' ? 0.9 : 1 }}
      >
        {xml ? <Drawing xml={xml} size={s} /> : <Mascot color={color} size={s} maxReps={0} />}
      </Animated.View>
      {emojis.map((e, i) => {
        const x = emojis.length === 1 ? 0.72 : [0.08, 0.72, 0.42][i % 3];
        return (
          <Animated.Text
            key={e + i}
            style={[
              styles.fx,
              {
                fontSize: s * (emojis.length === 1 ? 0.22 : 0.16),
                left: x * s,
                top: s * 0.02,
                opacity: fx.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 1, 1, mood === 'joie' ? 0 : 0.9] }),
                transform: [
                  { translateY: fx.interpolate({ inputRange: [0, 1], outputRange: [s * 0.15, -s * (0.04 + i * 0.05)] }) },
                  { scale: fx.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.3, 1.15, 1] }) },
                ],
              },
            ]}
          >
            {e}
          </Animated.Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fx: { position: 'absolute' },
});
