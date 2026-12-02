import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { DarkTheme, NavigationContainer, Theme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { initDatabase } from './src/db/database';
import DashboardScreen from './src/screens/DashboardScreen';
import WorkoutsScreen from './src/screens/WorkoutsScreen';
import NutritionScreen from './src/screens/NutritionScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import ShoppingScreen from './src/screens/ShoppingScreen';
import { Button } from './src/components/ui';
import { colors } from './src/theme';

type TabParamList = {
  Dashboard: undefined;
  Workouts: undefined;
  Nutrition: undefined;
  Shopping: undefined;
  Settings: undefined;
};

const Tab = createBottomTabNavigator<TabParamList>();

const navTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.accent,
    background: colors.background,
    card: colors.card,
    text: colors.text,
    border: colors.border,
    notification: colors.success,
  },
};

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Pictos Ionicons : contour au repos, plein quand l'onglet est actif. */
const TAB_ICONS: Record<keyof TabParamList, { on: IconName; off: IconName }> = {
  Dashboard: { on: 'home', off: 'home-outline' },
  Workouts: { on: 'barbell', off: 'barbell-outline' },
  Nutrition: { on: 'nutrition', off: 'nutrition-outline' },
  Shopping: { on: 'cart', off: 'cart-outline' },
  Settings: { on: 'settings', off: 'settings-outline' },
};

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const boot = useCallback(() => {
    setError(null);
    initDatabase()
      .then(() => setReady(true))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    boot();
  }, [boot]);

  if (!ready) {
    return (
      <SafeAreaProvider>
        <View style={styles.center}>
          <StatusBar style="light" />
          {error ? (
            <>
              <Text style={styles.errorTitle}>Erreur d'initialisation</Text>
              <Text style={styles.errorText}>{error}</Text>
              <Button label="Réessayer" onPress={boot} />
            </>
          ) : (
            <>
              <Text style={styles.brand}>FitTracker</Text>
              <ActivityIndicator color={colors.accent} size="large" />
            </>
          )}
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <NavigationContainer theme={navTheme}>
        <Tab.Navigator
          initialRouteName="Dashboard"
          screenOptions={({ route }) => ({
            headerShown: false,
            tabBarActiveTintColor: colors.accent,
            tabBarInactiveTintColor: colors.textDim,
            tabBarStyle: {
              backgroundColor: colors.card,
              borderTopColor: colors.border,
            },
            tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
            tabBarIcon: ({ focused, color, size }) => (
              <Ionicons
                name={focused ? TAB_ICONS[route.name].on : TAB_ICONS[route.name].off}
                size={size ?? 24}
                color={color}
              />
            ),
          })}
        >
          <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: "Aujourd'hui" }} />
          <Tab.Screen name="Workouts" component={WorkoutsScreen} options={{ title: 'Entraînement' }} />
          <Tab.Screen name="Nutrition" component={NutritionScreen} options={{ title: 'Nutrition' }} />
          <Tab.Screen name="Shopping" component={ShoppingScreen} options={{ title: 'Courses' }} />
          <Tab.Screen name="Settings" component={SettingsScreen} options={{ title: 'Réglages' }} />
        </Tab.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  brand: { color: colors.accent, fontSize: 32, fontWeight: '800', marginBottom: 24 },
  errorTitle: { color: colors.danger, fontSize: 20, fontWeight: '700', marginBottom: 8 },
  errorText: { color: colors.textMuted, textAlign: 'center', marginBottom: 20 },
});
