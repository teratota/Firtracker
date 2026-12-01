import React, { useCallback, useEffect, useState } from 'react';
import { DimensionValue, StyleSheet, Text, Vibration, View } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { formatClock } from '../utils/format';
import { Button } from './ui';

const PRESETS = [60, 90, 120];

export default function RestTimer() {
  const [endAt, setEndAt] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (endAt === null) return;
    const id = setInterval(() => {
      const t = Date.now();
      if (t >= endAt) {
        setEndAt(null);
        setFinished(true);
        Vibration.vibrate([0, 500, 250, 500, 250, 500]);
      } else {
        setNow(t);
      }
    }, 200);
    return () => clearInterval(id);
  }, [endAt]);

  useEffect(() => {
    if (!finished) return;
    const id = setTimeout(() => setFinished(false), 5000);
    return () => clearTimeout(id);
  }, [finished]);

  useEffect(() => () => Vibration.cancel(), []);

  const start = useCallback((seconds: number) => {
    const t = Date.now();
    Vibration.cancel();
    setTotal(seconds);
    setNow(t);
    setFinished(false);
    setEndAt(t + seconds * 1000);
  }, []);

  const stop = useCallback(() => {
    setEndAt(null);
    setFinished(false);
    Vibration.cancel();
  }, []);

  const running = endAt !== null;
  const remainingMs = running ? Math.max(0, endAt - now) : 0;
  const remaining = Math.ceil(remainingMs / 1000);
  const progress = running && total > 0 ? remainingMs / (total * 1000) : 0;

  return (
    <View style={[styles.container, finished && styles.containerDone]}>
      <View style={styles.top}>
        <View>
          <Text style={styles.label}>⏱ Minuteur de repos</Text>
          <Text style={[styles.clock, running && styles.clockRunning, finished && styles.clockDone]}>
            {finished ? 'Repos terminé !' : running ? formatClock(remaining) : '00:00'}
          </Text>
        </View>
        <View style={styles.buttons}>
          {PRESETS.map((s) => (
            <Button
              key={s}
              label={`${s}s`}
              small
              variant={running && total === s ? 'primary' : 'secondary'}
              onPress={() => start(s)}
              style={styles.preset}
            />
          ))}
          <Button label="Stop" small variant="danger" onPress={stop} disabled={!running && !finished} />
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${progress * 100}%` as DimensionValue }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  containerDone: { borderColor: colors.success },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  clock: { color: colors.textDim, fontSize: 30, fontWeight: '800', fontVariant: ['tabular-nums'] },
  clockRunning: { color: colors.accent },
  clockDone: { color: colors.success, fontSize: 20, paddingVertical: 6 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 1, marginLeft: spacing.sm },
  preset: { marginRight: 6 },
  track: {
    height: 6,
    backgroundColor: colors.background,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  fill: { height: '100%', backgroundColor: colors.accent, borderRadius: radius.pill },
});
