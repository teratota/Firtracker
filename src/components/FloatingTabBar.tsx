import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { colors, isLight } from '../theme';
import { useCompact } from '../hooks/useCompact';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const ICONS: Record<string, { on: IconName; off: IconName; label: string }> = {
  Dashboard: { on: 'heart-circle', off: 'heart-circle-outline', label: 'Accueil' },
  Workouts: { on: 'barbell', off: 'barbell-outline', label: 'Séances' },
  Nutrition: { on: 'nutrition', off: 'nutrition-outline', label: 'Nutrition' },
  Shopping: { on: 'restaurant', off: 'restaurant-outline', label: 'Repas' },
};

/**
 * Barre d'onglets flottante façon Samsung Health : pilule arrondie avec l'onglet actif surligné,
 * et un bouton rond à droite pour scanner un code-barres. Les Réglages s'ouvrent via l'avatar.
 */
export default function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name;
  const compact = useCompact();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, compact ? 4 : 10) + (compact ? 2 : 6) }, compact && styles.wrapCompact]}>
      <View style={[styles.pill, compact && styles.pillCompact, shadow]}>
        {state.routes
          .filter((r) => ICONS[r.name])
          .map((r) => {
            const focused = r.name === current;
            const icon = ICONS[r.name];
            return (
              <Pressable
                key={r.key}
                accessibilityRole="button"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={icon.label}
                onPress={() => {
                  const e = navigation.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
                  if (!focused && !e.defaultPrevented) navigation.navigate(r.name as never);
                }}
                style={[styles.item, compact && styles.itemCompact, focused && styles.itemOn]}
              >
                <Ionicons name={focused ? icon.on : icon.off} size={compact ? 20 : 24} color={focused ? colors.text : colors.textMuted} />
                {compact ? null : (
                  <Text style={[styles.label, focused && styles.labelOn]} numberOfLines={1}>
                    {icon.label}
                  </Text>
                )}
              </Pressable>
            );
          })}
      </View>
      <Pressable
        accessibilityLabel="Scanner un code-barres"
        onPress={() => (navigation as any).navigate('Nutrition', { scan: Date.now() })}
        style={({ pressed }) => [styles.fab, compact && styles.fabCompact, shadow, { opacity: pressed ? 0.8 : 1 }]}
      >
        <Ionicons name="scan-outline" size={compact ? 22 : 28} color={colors.text} />
        <Ionicons name="barcode-outline" size={14} color={colors.text} style={styles.fabInner} />
      </Pressable>
    </View>
  );
}

const shadow = {
  shadowColor: '#000',
  shadowOpacity: isLight ? 0.12 : 0.4,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 10,
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  pill: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.tabBar,
    borderRadius: 40,
    padding: 6,
    borderWidth: isLight ? 1 : 0,
    borderColor: colors.border,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 32 },
  itemOn: { backgroundColor: colors.tabActive },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '500', marginTop: 2 },
  labelOn: { color: colors.text, fontWeight: '700' },
  fab: {
    width: 70,
    height: 70,
    borderRadius: 35,
    marginLeft: 10,
    backgroundColor: colors.tabBar,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: isLight ? 1 : 0,
    borderColor: colors.border,
  },
  fabInner: { position: 'absolute' },
  wrapCompact: { paddingHorizontal: 8 },
  pillCompact: { padding: 3, borderRadius: 26 },
  itemCompact: { paddingVertical: 6, borderRadius: 22 },
  fabCompact: { width: 44, height: 44, borderRadius: 22, marginLeft: 6 },
});
