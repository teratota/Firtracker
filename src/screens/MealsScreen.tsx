import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MealPlanScreen from './MealPlanScreen';
import ShoppingScreen from './ShoppingScreen';
import { colors, radius } from '../theme';

type Tab = 'plan' | 'shopping';

/** Onglet « Repas » : planning de la semaine et liste de courses. */
export default function MealsScreen() {
  const [tab, setTab] = useState<Tab>('plan');
  const header = (
    <View style={styles.segment}>
      {(
        [
          ['plan', 'calendar-outline', 'Semaine'],
          ['shopping', 'cart-outline', 'Courses'],
        ] as const
      ).map(([key, icon, label]) => (
        <Pressable key={key} onPress={() => setTab(key)} style={[styles.seg, tab === key && styles.segOn]}>
          <Ionicons name={icon} size={16} color={tab === key ? colors.onAccent : colors.textMuted} />
          <Text style={[styles.segText, tab === key && styles.segTextOn]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
  return tab === 'plan' ? <MealPlanScreen header={header} /> : <ShoppingScreen header={header} />;
}

const styles = StyleSheet.create({
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
  },
  seg: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  segOn: { backgroundColor: colors.accent },
  segText: { color: colors.textMuted, fontWeight: '700', marginLeft: 6 },
  segTextOn: { color: colors.onAccent },
});
