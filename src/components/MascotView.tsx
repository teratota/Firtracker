import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Mascot from './Mascot';
import { Drawing } from './MascotDrawing';
import MascotReaction from './MascotReaction';
import type { Mood } from '../mascots/reactions';
import { MascotDef, MascotMove } from '../mascots';

interface Props {
  mascot: MascotDef;
  size?: number;
  /** Couleur de Hali (mascotte dessinée par l'appli). */
  color: string;
  onRep?: (n: number) => void;
  maxReps?: number;
  /** Image fixe, sans animation (vignettes). */
  still?: boolean;
  /** Réaction (scan, séance…) au lieu du geste sportif. */
  mood?: Mood | null;
}


/** Durées d'une répétition par mouvement : [effort, maintien, retour, pause] (ms). */
const TEMPO: Record<Exclude<MascotMove, 'hali'>, [number, number, number, number]> = {
  curl: [460, 160, 420, 140],
  press: [520, 240, 460, 160],
  swing: [420, 120, 420, 60],
  corde: [170, 20, 150, 10],
  pullup: [560, 220, 480, 160],
  boxe: [150, 90, 230, 260],
  course: [260, 30, 240, 20],
  yoga: [1500, 500, 1500, 300],
};

const EASE_UP: Record<Exclude<MascotMove, 'hali'>, (v: number) => number> = {
  curl: Easing.out(Easing.back(1.5)),
  press: Easing.out(Easing.back(1.3)),
  swing: Easing.inOut(Easing.sin),
  corde: Easing.out(Easing.quad),
  pullup: Easing.out(Easing.cubic),
  boxe: Easing.out(Easing.quad),
  course: Easing.out(Easing.quad),
  yoga: Easing.inOut(Easing.sin),
};

const EASE_DOWN: Record<Exclude<MascotMove, 'hali'>, (v: number) => number> = {
  curl: Easing.inOut(Easing.quad),
  press: Easing.inOut(Easing.quad),
  swing: Easing.inOut(Easing.sin),
  corde: Easing.in(Easing.quad),
  pullup: Easing.inOut(Easing.quad),
  boxe: Easing.out(Easing.back(2)),
  course: Easing.in(Easing.quad),
  yoga: Easing.inOut(Easing.sin),
};

/** Mascotte animée : chaque animal joue le geste de sa discipline (haltères, traction, boxe, course, yoga). */
export default function MascotView({ mascot, size = 220, color, onRep, maxReps = Infinity, still, mood }: Props) {
  if (mood) return <MascotReaction mascot={mascot} mood={mood} size={size} color={color} />;
  if (mascot.move === 'hali' || !mascot.svg) {
    return <Mascot color={color} size={size} onRep={onRep} maxReps={still ? 0 : maxReps} />;
  }
  return <AnimalMascot mascot={mascot} size={size} onRep={onRep} maxReps={still ? 0 : maxReps} />;
}

function AnimalMascot({ mascot, size, onRep, maxReps }: { mascot: MascotDef; size: number; onRep?: (n: number) => void; maxReps: number }) {
  const move = mascot.move as Exclude<MascotMove, 'hali'>;
  const xml = useMemo(() => mascot.svg!(), [mascot]);
  const p = useRef(new Animated.Value(0)).current; // 0 = repos, 1 = effort maximal
  const side = useRef(new Animated.Value(1)).current; // alterne gauche/droite (boxe, course)
  const drop = useRef(new Animated.Value(0)).current; // goutte de sueur / étincelle
  const reps = useRef(0);

  useEffect(() => {
    if (maxReps <= 0) return;
    let stopped = false;
    reps.current = 0;
    const [up, hold, down, rest] = TEMPO[move];
    const rep = () => {
      if (stopped) return;
      side.setValue(reps.current % 2 === 0 ? 1 : -1);
      drop.setValue(0);
      Animated.timing(drop, { toValue: 1, duration: up + hold + down, easing: Easing.in(Easing.quad), useNativeDriver: true }).start();
      Animated.sequence([
        Animated.timing(p, { toValue: 1, duration: up, easing: EASE_UP[move], useNativeDriver: true }),
        Animated.delay(hold),
        Animated.timing(p, { toValue: 0, duration: down, easing: EASE_DOWN[move], useNativeDriver: true }),
        Animated.delay(rest),
      ]).start(({ finished }) => {
        if (!finished || stopped) return;
        reps.current += 1;
        // Course / corde : une « répétition » comptée toutes les 2 foulées ou sauts.
        const per = move === 'course' || move === 'corde' ? 2 : 1;
        if (reps.current % per === 0) onRep?.(reps.current / per);
        if (reps.current >= maxReps * per) return;
        rep();
      });
    };
    rep();
    return () => {
      stopped = true;
      p.stopAnimation();
      drop.stopAnimation();
    };
  }, [move, maxReps, onRep, p, side, drop]);

  const s = size;
  const signed = Animated.multiply(p, side);
  let transform: any[] = [];
  let shadowScale: Animated.AnimatedInterpolation<number> | number = 1;
  let origin = '50% 92%';

  switch (move) {
    case 'curl':
      transform = [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -0.04 * s] }) },
        { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-7deg'] }) },
        { scaleY: p.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) },
      ];
      shadowScale = p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] });
      break;
    case 'press':
      transform = [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -0.06 * s] }) },
        { scaleY: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.97, 1.03, 1.05] }) },
        { scaleX: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1.02, 0.99, 0.98] }) },
      ];
      shadowScale = p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.85] });
      break;
    case 'swing':
      origin = '50% 15%';
      transform = [
        { rotate: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-7deg', '0deg', '7deg'] }) },
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -0.02 * s] }) },
      ];
      shadowScale = p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.92] });
      break;
    case 'corde':
      transform = [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -0.055 * s] }) },
        { scaleY: p.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.95, 1, 1.01] }) },
        { scaleX: p.interpolate({ inputRange: [0, 0.15, 1], outputRange: [1.04, 1, 1] }) },
      ];
      shadowScale = p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.75] });
      break;
    case 'pullup':
      transform = [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -0.085 * s] }) },
        { scaleY: p.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1.05, 1.02] }) },
        { scaleX: p.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0.97, 0.99] }) },
      ];
      shadowScale = p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.72] });
      break;
    case 'boxe':
      origin = '50% 70%';
      transform = [
        { translateX: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: [-0.06 * s, 0, 0.06 * s] }) },
        { rotate: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-5deg', '0deg', '5deg'] }) },
        { scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) },
      ];
      break;
    case 'course':
      transform = [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -0.09 * s] }) },
        { rotate: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-4deg', '0deg', '4deg'] }) },
        { scaleY: p.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0.94, 1, 1.02] }) },
        { scaleX: p.interpolate({ inputRange: [0, 0.12, 1], outputRange: [1.05, 1, 0.99] }) },
      ];
      shadowScale = p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.68] });
      break;
    case 'yoga':
      transform = [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, -0.035 * s] }) },
        { scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 1.045] }) },
      ];
      shadowScale = p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] });
      break;
  }

  // Effet par discipline : goutte de sueur, impact de coup, ou étincelle zen.
  const fx =
    move === 'boxe' ? (
      <Animated.Text
        style={[
          styles.fx,
          {
            fontSize: s * 0.13,
            top: s * 0.18,
            left: s * 0.5 - s * 0.065,
            opacity: p,
            transform: [
              { translateX: signed.interpolate({ inputRange: [-1, 0, 1], outputRange: [-0.42 * s, 0, 0.42 * s] }) },
              { scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1.1] }) },
            ],
          },
        ]}
      >
        💥
      </Animated.Text>
    ) : move === 'yoga' ? (
      <Animated.Text
        style={[
          styles.fx,
          {
            fontSize: s * 0.1,
            top: s * 0.02,
            right: s * 0.06,
            opacity: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0.2] }),
            transform: [{ rotate: p.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }],
          },
        ]}
      >
        ✨
      </Animated.Text>
    ) : (
      <Animated.View
        style={[
          styles.drop,
          {
            width: s * 0.045,
            height: s * 0.06,
            top: s * 0.16,
            right: s * 0.12,
            opacity: drop.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [0, 0.14 * s] }) },
              { translateX: drop.interpolate({ inputRange: [0, 1], outputRange: [0, 0.04 * s] }) },
            ],
          },
        ]}
      />
    );

  return (
    <View style={{ width: s, height: s * 1.06 }}>
      {maxReps > 0 ? (
      <Animated.View
        style={[
          styles.shadow,
          { width: s * 0.56, height: s * 0.06, left: s * 0.22, top: s * 0.98, transform: [{ scaleX: shadowScale }] },
        ]}
      />
      ) : null}
      <Animated.View style={{ width: s, height: s, transformOrigin: origin, transform }}>
        <Drawing xml={xml} size={s} />
      </Animated.View>
      {maxReps > 0 ? fx : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.28)' },
  fx: { position: 'absolute' },
  drop: {
    position: 'absolute',
    backgroundColor: '#5AC8FA',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 999,
    borderBottomLeftRadius: 999,
    borderBottomRightRadius: 999,
  },
});
