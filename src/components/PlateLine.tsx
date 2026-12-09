import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Storage } from 'expo-sqlite/kv-store';
import { Button, Chip } from './ui';
import { ALL_PLATES, BARS, DEFAULT_PLATES, PlatePrefs, platesFor, platesLabel } from '../workouts/plates';
import { colors, radius, spacing } from '../theme';

const KEY = 'fittracker.plates';

export function readPlatePrefs(): PlatePrefs {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? { ...DEFAULT_PLATES, ...JSON.parse(raw) } : DEFAULT_PLATES;
  } catch {
    return DEFAULT_PLATES;
  }
}

const fmt = (x: number) => String(x).replace('.', ',');

/** « Par côté : 25 + 5 + 1,25 » sous un exercice à la barre ; toucher pour régler la barre et les disques. */
export default function PlateLine({ kg }: { kg: number | null }) {
  const [prefs, setPrefs] = useState<PlatePrefs>(readPlatePrefs);
  const [open, setOpen] = useState(false);
  if (!kg) return null;
  const r = platesFor(kg, prefs);
  const update = (p: PlatePrefs) => {
    setPrefs(p);
    Storage.setItemSync(KEY, JSON.stringify(p));
  };
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityLabel="Disques à mettre sur la barre" style={styles.line}>
        <Text style={styles.text}>
          🏋️ {r ? `Par côté : ${platesLabel(r.perSide)}` : `Barre seule (${fmt(prefs.bar)} kg)`}
          {r && r.missing ? <Text style={styles.warn}> · {fmt(r.total)} kg possible</Text> : null}
        </Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.overlay} onPress={() => setOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.title}>Disques pour {fmt(kg)} kg</Text>
            {r ? (
              <View style={styles.bar}>
                <View style={styles.sleeve} />
                {r.perSide.map((p, i) => (
                  <View key={i} style={[styles.plate, { height: 30 + Math.min(25, p) * 3.2 }]}>
                    <Text style={styles.plateText}>{fmt(p)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <Text style={styles.label}>Barre</Text>
            <View style={styles.chips}>
              {BARS.map((b) => (
                <Chip key={b} label={`${b} kg`} selected={prefs.bar === b} onPress={() => update({ ...prefs, bar: b })} />
              ))}
            </View>
            <Text style={styles.label}>Mes disques</Text>
            <View style={styles.chips}>
              {ALL_PLATES.map((p) => (
                <Chip
                  key={p}
                  label={fmt(p)}
                  selected={prefs.plates.includes(p)}
                  onPress={() =>
                    update({ ...prefs, plates: prefs.plates.includes(p) ? prefs.plates.filter((x) => x !== p) : [...prefs.plates, p] })
                  }
                />
              ))}
            </View>
            <Button label="Fermer" variant="secondary" onPress={() => setOpen(false)} style={styles.mt} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  line: { marginBottom: 6 },
  text: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  warn: { color: colors.warning },
  overlay: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: 18, fontWeight: '800', marginBottom: spacing.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: spacing.md, minHeight: 112 },
  sleeve: { width: 60, height: 10, backgroundColor: colors.textDim, borderRadius: 3 },
  plate: { width: 30, borderRadius: 5, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  plateText: { color: colors.onAccent, fontSize: 10, fontWeight: '800', transform: [{ rotate: '-90deg' }], width: 40, textAlign: 'center' },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '600', marginTop: spacing.sm, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mt: { marginTop: spacing.md },
});
