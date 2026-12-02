import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Line, Path, Rect } from 'react-native-svg';
import { alpha } from '../theme';

/**
 * « Hali », la mascotte de FitTracker : une boule d'énergie avec bandeau de sport
 * qui soulève une haltère. Dessin vectoriel en couches animées (Animated, pilote natif).
 */

const VB_W = 240;
const VB_H = 260;
const LIFT = 58; // amplitude du mouvement (unités du dessin)

function shade(hex: string, f: number): string {
  const h = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * f))));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

interface Props {
  color: string;
  size?: number;
  /** Appelé à chaque répétition terminée (barre en haut). */
  onRep?: (n: number) => void;
  /** Nombre de répétitions avant de s'arrêter (infini par défaut). */
  maxReps?: number;
}

export default function Mascot({ color, size = 220, onRep, maxReps = Infinity }: Props) {
  const lift = useRef(new Animated.Value(1)).current; // 1 = barre basse, 0 = barre en haut
  const blink = useRef(new Animated.Value(1)).current;
  const sweat = useRef(new Animated.Value(0)).current;
  const reps = useRef(0);

  useEffect(() => {
    if (maxReps <= 0) return;
    let stopped = false;
    const rep = () => {
      if (stopped) return;
      Animated.sequence([
        Animated.timing(lift, { toValue: 0, duration: 480, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
        Animated.delay(160),
        Animated.timing(lift, { toValue: 1, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(120),
      ]).start(({ finished }) => {
        if (!finished || stopped) return;
        reps.current += 1;
        onRep?.(reps.current);
        if (reps.current >= maxReps) {
          blinkLoop.stop();
          blink.setValue(1);
          return;
        }
        rep();
      });
      // Goutte de sueur pendant l'effort.
      sweat.setValue(0);
      Animated.timing(sweat, { toValue: 1, duration: 900, delay: 250, easing: Easing.in(Easing.quad), useNativeDriver: true }).start();
    };
    const blinkLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(1900),
        Animated.timing(blink, { toValue: 0.1, duration: 70, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 1, duration: 90, useNativeDriver: true }),
      ])
    );
    blinkLoop.start();
    rep();
    return () => {
      stopped = true;
      lift.stopAnimation();
      sweat.stopAnimation();
      blinkLoop.stop();
    };
  }, [lift, blink, sweat, onRep, maxReps]);

  const scale = size / VB_W;
  const h = VB_H * scale;
  const dark = shade(color, 0.72);
  const plate = '#1f2937';

  const barY = lift.interpolate({ inputRange: [0, 1], outputRange: [0, LIFT * scale] });
  const squash = lift.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] });
  const stretch = lift.interpolate({ inputRange: [0, 1], outputRange: [1.04, 1] });
  const sweatY = sweat.interpolate({ inputRange: [0, 1], outputRange: [0, 46 * scale] });
  const sweatO = sweat.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] });

  return (
    <View style={{ width: size, height: h }}>
      {/* Bras + haltère (derrière le corps) */}
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: barY }] }]}>
        <Svg width={size} height={h} viewBox={`0 0 ${VB_W} ${VB_H}`}>
          <Line x1={78} y1={40} x2={74} y2={140} stroke={dark} strokeWidth={17} strokeLinecap="round" />
          <Line x1={162} y1={40} x2={166} y2={140} stroke={dark} strokeWidth={17} strokeLinecap="round" />
          <Rect x={26} y={36} width={188} height={8} rx={4} fill="#94a3b8" />
          <Rect x={14} y={25} width={12} height={30} rx={3} fill={plate} />
          <Rect x={24} y={16} width={16} height={48} rx={4} fill={plate} />
          <Rect x={200} y={16} width={16} height={48} rx={4} fill={plate} />
          <Rect x={214} y={25} width={12} height={30} rx={3} fill={plate} />
          <Circle cx={78} cy={40} r={12} fill={color} stroke={dark} strokeWidth={3} />
          <Circle cx={162} cy={40} r={12} fill={color} stroke={dark} strokeWidth={3} />
        </Svg>
      </Animated.View>

      {/* Corps (léger écrasement sous l'effort) */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transformOrigin: '50% 100%', transform: [{ scaleY: squash }, { scaleX: stretch }] },
        ]}
      >
        <Svg width={size} height={h} viewBox={`0 0 ${VB_W} ${VB_H}`}>
          <Defs>
            <ClipPath id="body">
              <Ellipse cx={120} cy={160} rx={68} ry={64} />
            </ClipPath>
          </Defs>
          {/* Jambes et chaussures */}
          <Rect x={90} y={210} width={18} height={34} rx={8} fill={dark} />
          <Rect x={132} y={210} width={18} height={34} rx={8} fill={dark} />
          <Ellipse cx={97} cy={248} rx={17} ry={8} fill={plate} />
          <Ellipse cx={143} cy={248} rx={17} ry={8} fill={plate} />
          {/* Corps */}
          <Ellipse cx={120} cy={160} rx={68} ry={64} fill={color} />
          <Ellipse cx={120} cy={186} rx={40} ry={28} fill="#ffffff" opacity={0.22} />
          {/* Bandeau */}
          <G clipPath="url(#body)">
            <Rect x={40} y={106} width={160} height={14} fill="#ef4444" />
            <Rect x={40} y={110} width={160} height={3} fill="#ffffff" opacity={0.5} />
          </G>
          <Path d="M184 112 q14 -6 22 4 q-12 2 -20 10 z" fill="#ef4444" />
          <Path d="M184 116 q10 8 20 20 q-12 -2 -22 -12 z" fill="#dc2626" />
          {/* Sourcils déterminés */}
          <Line x1={88} y1={128} x2={110} y2={133} stroke={plate} strokeWidth={5} strokeLinecap="round" />
          <Line x1={152} y1={128} x2={130} y2={133} stroke={plate} strokeWidth={5} strokeLinecap="round" />
          {/* Joues */}
          <Ellipse cx={86} cy={166} rx={9} ry={5.5} fill="#fb7185" opacity={0.55} />
          <Ellipse cx={154} cy={166} rx={9} ry={5.5} fill="#fb7185" opacity={0.55} />
          {/* Bouche : grand sourire d'effort */}
          <Path d="M104 166 Q120 182 136 166 Q120 172 104 166 Z" fill={plate} />
          <Path d="M110 169 Q120 175 130 169" stroke="#ffffff" strokeWidth={2.5} fill="none" strokeLinecap="round" />
        </Svg>
      </Animated.View>

      {/* Yeux (clignement) */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { transformOrigin: `50% ${(146 / VB_H) * 100}%`, transform: [{ scaleY: blink }] },
        ]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: '50% 100%', transform: [{ scaleY: squash }] }]}>
          <Svg width={size} height={h} viewBox={`0 0 ${VB_W} ${VB_H}`}>
            <Ellipse cx={100} cy={146} rx={11} ry={12.5} fill="#ffffff" />
            <Ellipse cx={140} cy={146} rx={11} ry={12.5} fill="#ffffff" />
            <Circle cx={102} cy={148} r={6} fill={plate} />
            <Circle cx={138} cy={148} r={6} fill={plate} />
            <Circle cx={104} cy={145.5} r={2} fill="#ffffff" />
            <Circle cx={140} cy={145.5} r={2} fill="#ffffff" />
          </Svg>
        </Animated.View>
      </Animated.View>

      {/* Goutte de sueur */}
      <Animated.View
        style={[StyleSheet.absoluteFill, { opacity: sweatO, transform: [{ translateY: sweatY }] }]}
        pointerEvents="none"
      >
        <Svg width={size} height={h} viewBox={`0 0 ${VB_W} ${VB_H}`}>
          <Path d="M58 118 q-7 11 0 16 q7 -5 0 -16 z" fill={alpha('#7dd3fc', 0.95)} />
        </Svg>
      </Animated.View>
    </View>
  );
}
