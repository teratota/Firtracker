import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { DarkTheme, NavigationContainer, Theme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initDatabase } from './src/db/database';
import DashboardScreen from './src/screens/DashboardScreen';
import WorkoutsScreen from './src/screens/WorkoutsScreen';
import NutritionScreen from './src/screens/NutritionScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { Button } from './src/components/ui';
import { colors } from './src/theme';

type TabParamList = {
  Dashboard: undefined;
  Workouts: undefined;
  Nutrition: undefined;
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

const TAB_ICONS: Record<keyof TabParamList, string> = {
  Dashboard: '🏠',
  Workouts: '🏋️',
  Nutrition: '🥗',
  Settings: '⚙️',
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
            tabBarIcon: ({ focused }) => (
              <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{TAB_ICONS[route.name]}</Text>
            ),
          })}
        >
          <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: "Aujourd'hui" }} />
          <Tab.Screen name="Workouts" component={WorkoutsScreen} options={{ title: 'Entraînement' }} />
          <Tab.Screen name="Nutrition" component={NutritionScreen} options={{ title: 'Nutrition' }} />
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
