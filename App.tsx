import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { DarkTheme, DefaultTheme, NavigationContainer, Theme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { initDatabase } from './src/db/database';
import DashboardScreen from './src/screens/DashboardScreen';
import WorkoutsScreen from './src/screens/WorkoutsScreen';
import NutritionScreen from './src/screens/NutritionScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import SleepScreen from './src/screens/SleepScreen';
import BodyScreen from './src/screens/BodyScreen';
import ProgressScreen from './src/screens/ProgressScreen';
import MotivationScreen from './src/screens/MotivationScreen';
import RunScreen from './src/screens/RunScreen';
import FastingScreen from './src/screens/FastingScreen';
import MobilityScreen from './src/screens/MobilityScreen';
import AiInsightsScreen from './src/screens/AiInsightsScreen';
import HomeGymScreen from './src/screens/HomeGymScreen';
import ProgramScreen from './src/screens/ProgramScreen';
import RemindersScreen from './src/screens/RemindersScreen';
import RecapScreen from './src/screens/RecapScreen';
import SupplementsScreen from './src/screens/SupplementsScreen';
import ProfilesScreen from './src/screens/ProfilesScreen';
import ChallengeScreen from './src/screens/ChallengeScreen';
import PainScreen from './src/screens/PainScreen';
import IntervalScreen from './src/screens/IntervalScreen';
import BoxingScreen from './src/screens/BoxingScreen';
import MeditationScreen from './src/screens/MeditationScreen';
import FormCheckScreen from './src/screens/FormCheckScreen';
import { PROFILE_CHANGED } from './src/profiles/profiles';
import { initReminders } from './src/reminders/reminders';
import { refreshWidget } from './src/widget/widgetTask';
import { createNavigationContainerRef } from '@react-navigation/native';
import { Linking } from 'react-native';
import MealsScreen from './src/screens/MealsScreen';
import { Button } from './src/components/ui';
import { colors, isLight, readSplashEnabled } from './src/theme';
import StartupSplash from './src/components/StartupSplash';
import FloatingTabBar from './src/components/FloatingTabBar';
import { runAutoBackup } from './src/backup/backup';
import { initWearSync } from './src/wear/wearSync';
import './src/notify';
import { celebrate, MascotCelebrationHost } from './src/components/MascotCelebration';
import { runAdaptiveAuto } from './src/nutrition/adaptiveAuto';

type TabParamList = {
  Dashboard: undefined;
  Workouts: { loadProgram?: number } | undefined;
  Nutrition: { scan?: number } | undefined;
  Shopping: undefined;
  Settings: undefined;
  Sleep: undefined;
  Body: undefined;
  Progress: undefined;
  Motivation: undefined;
  Run: undefined;
  Fasting: undefined;
  Mobility: undefined;
  Ai: { section?: 'bilan' | 'recettes' } | undefined;
  HomeGym: undefined;
  Program: undefined;
  Reminders: undefined;
  Recap: undefined;
  Supplements: undefined;
  Profiles: undefined;
  Intervals: undefined;
  Boxing: undefined;
  Meditation: { program?: string; at?: number } | undefined;
  Pain: undefined;
  Challenge: undefined;
  FormCheck: undefined;
};

const Tab = createBottomTabNavigator<TabParamList>();

const baseNav = isLight ? DefaultTheme : DarkTheme;
const navTheme: Theme = {
  ...baseNav,
  dark: !isLight,
  colors: {
    ...baseNav.colors,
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
  Shopping: { on: 'restaurant', off: 'restaurant-outline' },
  Settings: { on: 'settings', off: 'settings-outline' },
  Sleep: { on: 'moon', off: 'moon-outline' },
  Body: { on: 'body', off: 'body-outline' },
  Progress: { on: 'trophy', off: 'trophy-outline' },
  Motivation: { on: 'flame', off: 'flame-outline' },
  Run: { on: 'navigate', off: 'navigate-outline' },
  Fasting: { on: 'timer', off: 'timer-outline' },
  Mobility: { on: 'accessibility', off: 'accessibility-outline' },
  Ai: { on: 'sparkles', off: 'sparkles-outline' },
  HomeGym: { on: 'barbell', off: 'barbell-outline' },
  Program: { on: 'calendar', off: 'calendar-outline' },
  Reminders: { on: 'notifications', off: 'notifications-outline' },
  Recap: { on: 'stats-chart', off: 'stats-chart-outline' },
  Supplements: { on: 'medkit', off: 'medkit-outline' },
  Profiles: { on: 'people', off: 'people-outline' },
  Intervals: { on: 'stopwatch', off: 'stopwatch-outline' },
  Boxing: { on: 'hand-left', off: 'hand-left-outline' },
  Meditation: { on: 'leaf', off: 'leaf-outline' },
  Pain: { on: 'bandage', off: 'bandage-outline' },
  Challenge: { on: 'podium', off: 'podium-outline' },
  FormCheck: { on: 'videocam', off: 'videocam-outline' },
};

const navRef = createNavigationContainerRef();

export default function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [splashDone, setSplashDone] = useState(() => !readSplashEnabled());
  const endSplash = useCallback(() => setSplashDone(true), []);

  const boot = useCallback(() => {
    setError(null);
    initDatabase()
      .then(() => {
        setReady(true);
        // Sauvegarde hebdomadaire (si un dossier a été choisi) et badges, sans bloquer le démarrage.
        setTimeout(() => {
          runAutoBackup().catch(() => undefined);
          initReminders().catch(() => undefined);
          // Objectif calorique adaptatif : réajustement hebdomadaire (si activé).
          runAdaptiveAuto()
            .then((c) => {
              if (c) celebrate({ mood: 'joie', title: 'Objectif calorique réajusté', text: `${c.from} → ${c.to} kcal par jour, d'après ta dépense réelle.` });
            })
            .catch(() => undefined);
        }, 4000);
        initWearSync();
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    boot();
  }, [boot]);

  // Changement de profil : toute la navigation est recréée sur la nouvelle base (retour à l'accueil).
  const [navKey, setNavKey] = useState(0);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(PROFILE_CHANGED, () => {
      setNavKey((k) => k + 1);
      refreshWidget().catch(() => undefined);
    });
    return () => sub.remove();
  }, []);

  // Lien du widget (fittracker://scan) : ouvre directement le scanner.
  const handleUrl = useCallback((url: string | null | undefined) => {
    if (!url || !navRef.isReady()) return;
    if (url.includes('scan')) (navRef as any).navigate('Nutrition', { scan: Date.now() });
    else if (url.includes('seance')) (navRef as any).navigate('Workouts', { loadProgram: Date.now() });
  }, []);
  const onNavReady = useCallback(() => {
    Linking.getInitialURL().then(handleUrl).catch(() => undefined);
    refreshWidget().catch(() => undefined);
  }, [handleUrl]);
  useEffect(() => {
    const sub = Linking.addEventListener('url', (e) => handleUrl(e.url));
    return () => sub.remove();
  }, [handleUrl]);

  if (error || (!ready && splashDone)) {
    return (
      <SafeAreaProvider>
        <View style={styles.center}>
          <StatusBar style={isLight ? 'dark' : 'light'} />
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
      <StatusBar style={isLight ? 'dark' : 'light'} />
      {ready ? (
      <NavigationContainer key={navKey} theme={navTheme} ref={navRef} onReady={onNavReady}>
        <Tab.Navigator
          initialRouteName="Dashboard"
          tabBar={(props) => <FloatingTabBar {...props} />}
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
          <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'Accueil' }} />
          <Tab.Screen name="Workouts" component={WorkoutsScreen} options={{ title: 'Séances' }} />
          <Tab.Screen name="Nutrition" component={NutritionScreen} options={{ title: 'Nutrition' }} />
          <Tab.Screen name="Shopping" component={MealsScreen} options={{ title: 'Repas' }} />
          <Tab.Screen name="Settings" component={SettingsScreen} options={{ title: 'Réglages' }} />
          <Tab.Screen name="Sleep" component={SleepScreen} options={{ title: 'Sommeil' }} />
          <Tab.Screen name="Body" component={BodyScreen} options={{ title: 'Poids' }} />
          <Tab.Screen name="Progress" component={ProgressScreen} options={{ title: 'Records' }} />
          <Tab.Screen name="Motivation" component={MotivationScreen} options={{ title: 'Motivation' }} />
          <Tab.Screen name="Run" component={RunScreen} options={{ title: 'Sortie GPS' }} />
          <Tab.Screen name="Fasting" component={FastingScreen} options={{ title: 'Jeûne' }} />
          <Tab.Screen name="Mobility" component={MobilityScreen} options={{ title: 'Mobilité' }} />
          <Tab.Screen name="Ai" component={AiInsightsScreen} options={{ title: 'Coach IA' }} />
          <Tab.Screen name="HomeGym" component={HomeGymScreen} options={{ title: 'Mon matériel' }} />
          <Tab.Screen name="Program" component={ProgramScreen} options={{ title: 'Programme' }} />
          <Tab.Screen name="Reminders" component={RemindersScreen} options={{ title: 'Rappels' }} />
          <Tab.Screen name="Recap" component={RecapScreen} options={{ title: 'Bilan' }} />
          <Tab.Screen name="Supplements" component={SupplementsScreen} options={{ title: 'Compléments' }} />
          <Tab.Screen name="Profiles" component={ProfilesScreen} options={{ title: 'Profils' }} />
          <Tab.Screen name="Challenge" component={ChallengeScreen} options={{ title: 'Défi' }} />
          <Tab.Screen name="Pain" component={PainScreen} options={{ title: 'Douleurs' }} />
          <Tab.Screen name="Intervals" component={IntervalScreen} options={{ title: 'Intervalles' }} />
          <Tab.Screen name="Boxing" component={BoxingScreen} options={{ title: 'Sac de frappe' }} />
          <Tab.Screen name="Meditation" component={MeditationScreen} options={{ title: 'Détente' }} />
          <Tab.Screen name="FormCheck" component={FormCheckScreen} options={{ title: 'Technique' }} />
        </Tab.Navigator>
      </NavigationContainer>
      ) : (
        <View style={styles.fill} />
      )}
      {ready ? <MascotCelebrationHost /> : null}
      {!splashDone ? <StartupSplash ready={ready} onDone={endSplash} /> : null}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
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
