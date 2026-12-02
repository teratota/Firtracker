import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '../theme';

/** Halo d'ambiance en haut de l'écran (doré + couleur d'accent), à la Samsung Health. */
export default function AmbientGlow({ height = 520 }: { height?: number }) {
  const { width } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height }]}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="warm" cx="45%" cy="0%" rx="85%" ry="75%" fx="45%" fy="0%">
            <Stop offset="0" stopColor={colors.glowWarm} stopOpacity={colors.glowWarmOpacity} />
            <Stop offset="0.55" stopColor={colors.glowWarm} stopOpacity={colors.glowWarmOpacity * 0.35} />
            <Stop offset="1" stopColor={colors.glowWarm} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="accent" cx="95%" cy="5%" rx="60%" ry="50%" fx="95%" fy="5%">
            <Stop offset="0" stopColor={colors.glowAccent} stopOpacity={0.22} />
            <Stop offset="1" stopColor={colors.glowAccent} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="base" cx="10%" cy="100%" rx="80%" ry="60%" fx="10%" fy="100%">
            <Stop offset="0" stopColor={colors.glowBase} stopOpacity={0.5} />
            <Stop offset="1" stopColor={colors.glowBase} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={width} height={height} fill="url(#base)" />
        <Rect x="0" y="0" width={width} height={height} fill="url(#warm)" />
        <Rect x="0" y="0" width={width} height={height} fill="url(#accent)" />
      </Svg>
    </View>
  );
}
