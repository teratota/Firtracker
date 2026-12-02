import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle, StyleProp } from 'react-native';
import MascotView from './MascotView';
import { currentMascot } from '../mascots';
import { Mood, MOOD_EMOJI } from '../mascots/reactions';
import { colors, radius, spacing } from '../theme';

interface Props {
  mood: Mood;
  text: string;
  title?: string;
  size?: number;
  /** Couleur d'accent de la bulle (par défaut : accent du thème). */
  tint?: string;
  style?: StyleProp<ViewStyle>;
}

/** La mascotte qui parle : réaction animée + bulle. Un appui rejoue la réaction. */
export default function MascotBubble({ mood, text, title, size = 96, tint = colors.accent, style }: Props) {
  const [replay, setReplay] = useState(0);
  const mascot = currentMascot();
  return (
    <Pressable
      onPress={() => setReplay((r) => r + 1)}
      accessibilityLabel={`${mascot.name} : ${text}`}
      style={[styles.row, style]}
    >
      <MascotView key={`${mascot.id}-${mood}-${replay}`} mascot={mascot} mood={mood} size={size} color={colors.accent} />
      <View style={[styles.bubble, { borderColor: tint }]}>
        <View style={[styles.tail, { borderRightColor: tint }]} />
        <View style={[styles.tailInner]} />
        {title ? (
          <Text style={[styles.title, { color: tint }]}>
            {MOOD_EMOJI[mood]} {title}
          </Text>
        ) : null}
        <Text style={styles.text}>{text}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  bubble: {
    flex: 1,
    marginLeft: spacing.md,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  tail: {
    position: 'absolute',
    left: -12,
    top: '50%',
    marginTop: -9,
    width: 0,
    height: 0,
    borderTopWidth: 9,
    borderBottomWidth: 9,
    borderRightWidth: 12,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  tailInner: {
    position: 'absolute',
    left: -8,
    top: '50%',
    marginTop: -6,
    width: 0,
    height: 0,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderRightWidth: 9,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: colors.card,
  },
  title: { fontWeight: '900', fontSize: 15, marginBottom: 2 },
  text: { color: colors.text, fontSize: 14, lineHeight: 19 },
});
