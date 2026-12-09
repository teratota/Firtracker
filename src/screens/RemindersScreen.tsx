import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Card, Screen, SectionTitle } from '../components/ui';
import { Clock, clockLabel, DAY_LABELS, readReminders, ReminderPrefs, saveReminders, shiftClock } from '../reminders/reminders';
import { colors, radius, spacing } from '../theme';

/** Rappels configurables : pesée, séance, repas non noté, photo de progression. */
export default function RemindersScreen() {
  const navigation = useNavigation<any>();
  const [p, setP] = useState<ReminderPrefs | null>(null);

  useFocusEffect(
    useCallback(() => {
      readReminders().then(setP).catch(() => undefined);
    }, [])
  );

  const update = async (next: ReminderPrefs) => {
    setP(next);
    const ok = await saveReminders(next);
    if (!ok) Alert.alert('Notifications', 'Autorise les notifications de FitTracker dans les réglages Android pour recevoir les rappels.');
  };

  if (!p) return <Screen title="Rappels">{null}</Screen>;

  return (
    <Screen title="Rappels" subtitle="Notifications locales, sans compte ni internet">
      <Pressable onPress={() => navigation.navigate('Settings')} style={styles.back} accessibilityLabel="Retour aux réglages">
        <Ionicons name="chevron-back" size={18} color={colors.accent} />
        <Text style={styles.backText}>Réglages</Text>
      </Pressable>

      <SectionTitle>Corps</SectionTitle>
      <Card>
        <Row
          emoji="⚖️"
          title="Pesée du matin"
          sub="Chaque jour"
          on={p.weigh.on}
          onToggle={(on) => update({ ...p, weigh: { ...p.weigh, on } })}
        />
        {p.weigh.on ? <TimeStepper value={p.weigh.at} onChange={(at) => update({ ...p, weigh: { ...p.weigh, at } })} /> : null}
        <View style={styles.sep} />
        <Row
          emoji="📸"
          title="Photo de progression"
          sub="Une fois par semaine"
          on={p.photo.on}
          onToggle={(on) => update({ ...p, photo: { ...p.photo, on } })}
        />
        {p.photo.on ? (
          <>
            <Days selected={[p.photo.day]} onPress={(d) => update({ ...p, photo: { ...p.photo, day: d } })} />
            <TimeStepper value={p.photo.at} onChange={(at) => update({ ...p, photo: { ...p.photo, at } })} />
          </>
        ) : null}
      </Card>

      <SectionTitle>Entraînement</SectionTitle>
      <Card>
        <Row
          emoji="🏋️"
          title="Séance prévue"
          sub={p.workout.on ? `${p.workout.days.length} jour${p.workout.days.length > 1 ? 's' : ''} par semaine` : 'Les jours que tu choisis'}
          on={p.workout.on}
          onToggle={(on) => update({ ...p, workout: { ...p.workout, on } })}
        />
        {p.workout.on ? (
          <>
            <Days
              selected={p.workout.days}
              onPress={(d) => {
                const days = p.workout.days.includes(d) ? p.workout.days.filter((x) => x !== d) : [...p.workout.days, d].sort();
                update({ ...p, workout: { ...p.workout, days } });
              }}
            />
            <TimeStepper value={p.workout.at} onChange={(at) => update({ ...p, workout: { ...p.workout, at } })} />
          </>
        ) : null}
      </Card>

      <SectionTitle>Nutrition</SectionTitle>
      <Card>
        <Row
          emoji="🍽️"
          title="Repas non noté"
          sub="Seulement si le déjeuner ou le dîner manque dans le journal"
          on={p.meals.on}
          onToggle={(on) => update({ ...p, meals: { ...p.meals, on } })}
        />
        {p.meals.on ? (
          <>
            <TimeStepper label="Déjeuner" value={p.meals.lunch} onChange={(lunch) => update({ ...p, meals: { ...p.meals, lunch } })} />
            <TimeStepper label="Dîner" value={p.meals.dinner} onChange={(dinner) => update({ ...p, meals: { ...p.meals, dinner } })} />
          </>
        ) : null}
      </Card>
      <Text style={styles.small}>
        Les rappels d'eau, du coucher, du jeûne et des compléments se règlent sur leurs écrans respectifs.
      </Text>
    </Screen>
  );
}

function Row({ emoji, title, sub, on, onToggle }: { emoji: string; title: string; sub: string; on: boolean; onToggle: (v: boolean) => void }) {
  return (
    <View style={styles.row}>
      <Text style={styles.emoji}>{emoji}</Text>
      <View style={styles.flex}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.small}>{sub}</Text>
      </View>
      <Switch value={on} onValueChange={onToggle} trackColor={{ true: colors.accent, false: colors.border }} />
    </View>
  );
}

function TimeStepper({ value, onChange, label = 'Heure' }: { value: Clock; onChange: (c: Clock) => void; label?: string }) {
  return (
    <View style={styles.stepper}>
      <Text style={[styles.muted, styles.flex]}>{label}</Text>
      <Pressable onPress={() => onChange(shiftClock(value, -15))} hitSlop={8} accessibilityLabel="15 minutes plus tôt" style={styles.stepBtn}>
        <Ionicons name="remove" size={18} color={colors.accent} />
      </Pressable>
      <Text style={styles.time}>{clockLabel(value)}</Text>
      <Pressable onPress={() => onChange(shiftClock(value, 15))} hitSlop={8} accessibilityLabel="15 minutes plus tard" style={styles.stepBtn}>
        <Ionicons name="add" size={18} color={colors.accent} />
      </Pressable>
    </View>
  );
}

function Days({ selected, onPress }: { selected: number[]; onPress: (d: number) => void }) {
  return (
    <View style={styles.days}>
      {DAY_LABELS.map((l, i) => {
        const d = i + 1;
        const on = selected.includes(d);
        return (
          <Pressable key={l} onPress={() => onPress(d)} accessibilityLabel={l} style={[styles.day, on && styles.dayOn]}>
            <Text style={[styles.dayText, on && styles.dayTextOn]}>{l}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm },
  backText: { color: colors.accent, fontWeight: '600' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  emoji: { fontSize: 22 },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  muted: { color: colors.textMuted, fontSize: 14 },
  small: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing.sm },
  stepBtn: { backgroundColor: colors.cardAlt, borderRadius: radius.pill, padding: 6 },
  time: { color: colors.text, fontSize: 17, fontWeight: '800', minWidth: 56, textAlign: 'center' },
  days: { flexDirection: 'row', gap: 4, marginTop: spacing.sm },
  day: { flex: 1, paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.cardAlt, alignItems: 'center' },
  dayOn: { backgroundColor: colors.accent },
  dayText: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  dayTextOn: { color: colors.onAccent },
});
