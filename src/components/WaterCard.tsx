import React, { useCallback, useEffect, useState } from 'react';
import { Alert, DeviceEventEmitter, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { pushWatchState, WEAR_CHANGED } from '../wear/wearSync';
import { Ionicons } from '@expo/vector-icons';
import { Chip } from './ui';
import { addWater, loadWaterDay, readWaterPrefs, saveWaterPrefs, undoWater, WaterDay, WaterPrefs } from '../water/water';
import { colors, radius, spacing } from '../theme';
import { todayISO } from '../utils/format';

interface Props {
  date: string;
  /** Prévenir l'accueil (mascotte, badges) quand le total change. */
  onChange?: (d: WaterDay) => void;
}

const WATER = '#38bdf8';

/** Compteur d'eau : un tap = un verre. */
export default function WaterCard({ date, onChange }: Props) {
  const [day, setDay] = useState<WaterDay | null>(null);
  const [prefs, setPrefs] = useState<WaterPrefs>({ glassMl: 250, reminders: false });
  const [open, setOpen] = useState(false);
  const editable = date === todayISO() || date < todayISO();

  const load = useCallback(async () => {
    const [d, p] = await Promise.all([loadWaterDay(date), readWaterPrefs()]);
    setDay(d);
    setPrefs(p);
    onChange?.(d);
  }, [date, onChange]);

  useEffect(() => {
    load().catch(() => undefined);
    // Verre ajouté depuis la montre : on recharge.
    const sub = DeviceEventEmitter.addListener(WEAR_CHANGED, () => load().catch(() => undefined));
    return () => sub.remove();
  }, [load]);

  const add = async () => {
    await addWater(date, prefs.glassMl);
    await load();
    pushWatchState();
  };
  const undo = async () => {
    await undoWater(date);
    await load();
    pushWatchState();
  };
  const updatePrefs = async (p: WaterPrefs) => {
    setPrefs(p);
    const ok = await saveWaterPrefs(p);
    if (!ok && p.reminders) {
      Alert.alert('Notifications', 'Autorise les notifications de FitTracker pour recevoir les rappels.');
      setPrefs({ ...p, reminders: false });
      await saveWaterPrefs({ ...p, reminders: false });
    }
  };

  const total = day?.total ?? 0;
  const goal = day?.goal ?? 2000;
  const pct = Math.min(1, total / goal);
  const glasses = Math.ceil(goal / prefs.glassMl);
  const filled = Math.floor(total / prefs.glassMl);
  const done = total >= goal;

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={styles.big}>
            {(total / 1000).toFixed(2).replace('.', ',')} <Text style={styles.unit}>/ {(goal / 1000).toFixed(1).replace('.', ',')} L</Text>
          </Text>
          <Text style={styles.muted}>
            {done ? 'Objectif atteint 🎉' : `Encore ${Math.ceil((goal - total) / prefs.glassMl)} verre${goal - total > prefs.glassMl ? 's' : ''}`}
            {day?.trainingMin ? ` · +${Math.round((day.trainingMin / 60) * 500)} ml pour l'entraînement` : ''}
          </Text>
        </View>
        {editable ? (
          <>
            <Pressable onPress={undo} style={styles.minus} accessibilityLabel="Retirer un verre" hitSlop={8}>
              <Ionicons name="remove" size={20} color={colors.text} />
            </Pressable>
            <Pressable onPress={add} style={styles.plus} accessibilityLabel="Ajouter un verre d'eau">
              <Ionicons name="water" size={20} color="#fff" />
              <Text style={styles.plusText}>+{prefs.glassMl}</Text>
            </Pressable>
          </>
        ) : null}
      </View>
      <View style={styles.glasses}>
        {Array.from({ length: Math.min(glasses, 16) }).map((_, i) => (
          <Ionicons key={i} name={i < filled ? 'water' : 'water-outline'} size={18} color={i < filled ? WATER : colors.textDim} />
        ))}
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct * 100}%` }]} />
      </View>
      {day?.healthMl ? <Text style={styles.small}>Dont {day.healthMl} ml notés dans Samsung Health</Text> : null}
      <Pressable onPress={() => setOpen((o) => !o)} style={styles.settingsBtn} accessibilityLabel="Réglages de l'hydratation">
        <Text style={styles.link}>{open ? 'Masquer les réglages' : 'Taille du verre et rappels'}</Text>
      </Pressable>
      {open ? (
        <View style={styles.settings}>
          <View style={styles.chips}>
            {[150, 250, 330, 500].map((ml) => (
              <Chip key={ml} label={`${ml} ml`} selected={prefs.glassMl === ml} onPress={() => updatePrefs({ ...prefs, glassMl: ml })} />
            ))}
          </View>
          <View style={styles.row}>
            <Text style={[styles.muted, styles.flex]}>Rappels toutes les 2 h (10 h – 20 h)</Text>
            <Switch
              value={prefs.reminders}
              onValueChange={(v) => updatePrefs({ ...prefs, reminders: v })}
              trackColor={{ true: colors.accent, false: colors.cardAlt }}
              accessibilityLabel="Rappels d'hydratation"
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md, gap: 10, marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
  big: { color: colors.text, fontSize: 26, fontWeight: '800' },
  unit: { color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  muted: { color: colors.textMuted, fontSize: 13 },
  small: { color: colors.textDim, fontSize: 12 },
  minus: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.cardAlt, alignItems: 'center', justifyContent: 'center' },
  plus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: WATER,
    borderRadius: 22,
    paddingHorizontal: 14,
    height: 44,
  },
  plusText: { color: '#fff', fontWeight: '800' },
  glasses: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: WATER },
  settingsBtn: { alignSelf: 'flex-start' },
  link: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  settings: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
