import React, { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { buildBodySvg, Muscle } from '../data/muscles';
import { colors, isLight } from '../theme';

export const MUSCLE_HOT = '#FF5A36';

interface Props {
  levels: Partial<Record<Muscle, number>>;
  width?: number;
  /** Légende « principal / secondaire ». */
  legend?: boolean;
}

/** Silhouettes face + dos avec les muscles sollicités en couleur. */
function BodyMap({ levels, width = 300, legend }: Props) {
  const xml = useMemo(
    () =>
      buildBodySvg(levels, {
        base: isLight ? '#d9dbe0' : colors.cardAlt,
        idle: isLight ? '#c3c6cd' : '#3b3e45',
        hot: MUSCLE_HOT,
        label: colors.textMuted,
      }),
    [levels]
  );
  return (
    <View style={styles.wrap}>
      <SvgXml xml={xml} width={width} height={(width * 424) / 420} />
      {legend ? (
        <View style={styles.legend}>
          <View style={[styles.dot, { backgroundColor: MUSCLE_HOT }]} />
          <Text style={styles.legendText}>Principal</Text>
          <View style={[styles.dot, { backgroundColor: MUSCLE_HOT, opacity: 0.55 }]} />
          <Text style={styles.legendText}>Secondaire</Text>
        </View>
      ) : null}
    </View>
  );
}

export default memo(BodyMap);

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  legend: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  dot: { width: 12, height: 12, borderRadius: 6, marginRight: 5, marginLeft: 12 },
  legendText: { color: colors.textMuted, fontSize: 12 },
});
