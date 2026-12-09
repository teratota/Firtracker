import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  currentDbName,
  exportAllAsJson,
  getSettings,
  getStats,
  prepareDatabaseFileForExport,
  updateSettings,
} from '../db/database';
import { Button, Card, Field, Screen, SectionTitle } from '../components/ui';
import AppearanceSettings from '../components/AppearanceSettings';
import BackupSection from '../components/BackupSection';
import WatchStatus from '../components/WatchStatus';
import { colors, radius, spacing } from '../theme';
import type { AppStats } from '../types';
import { numToInput, parseDecimal, todayISO } from '../utils/format';
import { openHealthConnect, requestStepsAccess } from '../health/steps';

function cacheDir(): string {
  const dir = FileSystem.cacheDirectory;
  if (!dir) throw new Error('Répertoire cache indisponible.');
  return dir;
}

async function resolveDatabaseUri(): Promise<string> {
  const primary = await prepareDatabaseFileForExport();
  const info = await FileSystem.getInfoAsync(primary);
  if (info.exists) return primary;
  const fallback = `${FileSystem.documentDirectory ?? ''}SQLite/${currentDbName()}`;
  const fbInfo = await FileSystem.getInfoAsync(fallback);
  if (fbInfo.exists) return fallback;
  throw new Error(`Fichier ${currentDbName()} introuvable.`);
}

export default function SettingsScreen() {
  const navigation = useNavigation<any>();
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fats, setFats] = useState('');
  const [stepsTarget, setStepsTarget] = useState('');
  const [weight, setWeight] = useState('');
  const [rest, setRest] = useState('');
  const [stats, setStats] = useState<AppStats | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<'db' | 'json' | null>(null);

  const load = useCallback(async () => {
    const [s, st] = await Promise.all([getSettings(), getStats()]);
    setCalories(numToInput(s.target_calories));
    setProtein(numToInput(s.target_protein));
    setCarbs(numToInput(s.target_carbs));
    setFats(numToInput(s.target_fats));
    setStepsTarget(numToInput(s.target_steps));
    setWeight(numToInput(s.body_weight_kg));
    setRest(numToInput(s.rest_seconds));
    setStats(st);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch((e) => console.warn('Settings load error', e));
    }, [load])
  );

  const save = async () => {
    const values = [calories, protein, carbs, fats, stepsTarget, weight, rest].map(parseDecimal);
    if (values.some((v) => v === null || v <= 0)) {
      Alert.alert('Valeurs invalides', 'Tous les objectifs doivent être des nombres positifs.');
      return;
    }
    const [c, p, g, l, st, kg, rs] = values as number[];
    setSaving(true);
    try {
      await updateSettings({
        target_calories: Math.round(c),
        target_protein: p,
        target_carbs: g,
        target_fats: l,
        target_steps: Math.round(st),
        body_weight_kg: kg,
        rest_seconds: Math.round(rs),
      });
      await load();
      Alert.alert(
        'Objectifs enregistrés ✅',
        `${Math.round(c)} kcal · ${p} g P · ${g} g G · ${l} g L · ${Math.round(st)} pas`
      );
    } catch (e) {
      Alert.alert('Erreur', `Sauvegarde impossible.\n${String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const applyMacroCalories = () => {
    const p = parseDecimal(protein) ?? 0;
    const g = parseDecimal(carbs) ?? 0;
    const l = parseDecimal(fats) ?? 0;
    setCalories(String(Math.round(p * 4 + g * 4 + l * 9)));
  };

  const ensureSharing = async (): Promise<boolean> => {
    const ok = await Sharing.isAvailableAsync();
    if (!ok) Alert.alert('Partage indisponible', "Le partage de fichiers n'est pas disponible sur cet appareil.");
    return ok;
  };

  const exportDatabase = async () => {
    if (!(await ensureSharing())) return;
    setExporting('db');
    try {
      const src = await resolveDatabaseUri();
      const dest = `${cacheDir()}fittracker-${todayISO()}.db`;
      await FileSystem.deleteAsync(dest, { idempotent: true });
      await FileSystem.copyAsync({ from: src, to: dest });
      await Sharing.shareAsync(dest, {
        mimeType: 'application/x-sqlite3',
        dialogTitle: 'Exporter fittracker.db',
      });
    } catch (e) {
      Alert.alert('Export impossible', String(e));
    } finally {
      setExporting(null);
    }
  };

  const exportJson = async () => {
    if (!(await ensureSharing())) return;
    setExporting('json');
    try {
      const data = await exportAllAsJson();
      const dest = `${cacheDir()}fittracker-export-${todayISO()}.json`;
      await FileSystem.writeAsStringAsync(dest, JSON.stringify(data, null, 2), {
        encoding: FileSystem.EncodingType.UTF8,
      });
      await Sharing.shareAsync(dest, {
        mimeType: 'application/json',
        dialogTitle: 'Exporter les données FitTracker (JSON)',
      });
    } catch (e) {
      Alert.alert('Export impossible', String(e));
    } finally {
      setExporting(null);
    }
  };

  const p = parseDecimal(protein) ?? 0;
  const g = parseDecimal(carbs) ?? 0;
  const l = parseDecimal(fats) ?? 0;
  const macroKcal = Math.round(p * 4 + g * 4 + l * 9);

  return (
    <Screen title="Réglages" subtitle="Objectifs & sauvegarde">
      <AppearanceSettings />

      <Pressable
        onPress={() => navigation.navigate('Profiles')}
        accessibilityLabel="Profils"
        style={({ pressed }) => [styles.linkRow, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Text style={styles.linkEmoji}>👥</Text>
        <View style={styles.linkBody}>
          <Text style={styles.linkTitle}>Profils</Text>
          <Text style={styles.linkSub}>Plusieurs personnes sur le même téléphone</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </Pressable>

      <Pressable
        onPress={() => navigation.navigate('Reminders')}
        accessibilityLabel="Rappels"
        style={({ pressed }) => [styles.linkRow, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Text style={styles.linkEmoji}>🔔</Text>
        <View style={styles.linkBody}>
          <Text style={styles.linkTitle}>Rappels</Text>
          <Text style={styles.linkSub}>Pesée, séance, repas non noté, photo de progression</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </Pressable>

      <SectionTitle>Objectifs journaliers</SectionTitle>
      <Card>
        <Field label="Calories (kcal)" keyboardType="number-pad" value={calories} onChangeText={setCalories} />
        <View style={styles.row}>
          <Field
            label="Protéines (g)"
            containerStyle={styles.cell}
            keyboardType="decimal-pad"
            value={protein}
            onChangeText={setProtein}
          />
          <Field
            label="Glucides (g)"
            containerStyle={styles.cell}
            keyboardType="decimal-pad"
            value={carbs}
            onChangeText={setCarbs}
          />
          <Field
            label="Lipides (g)"
            containerStyle={[styles.cell, styles.cellLast]}
            keyboardType="decimal-pad"
            value={fats}
            onChangeText={setFats}
          />
        </View>
        <View style={styles.row}>
          <Field
            label="Poids (kg)"
            containerStyle={styles.cell}
            keyboardType="decimal-pad"
            value={weight}
            onChangeText={setWeight}
          />
          <Field
            label="Repos entre séries (s)"
            containerStyle={[styles.cell, styles.cellLast]}
            keyboardType="number-pad"
            value={rest}
            onChangeText={setRest}
          />
        </View>
        <Text style={styles.hintSmall}>Utilisés pour estimer les calories dépensées en musculation.</Text>
        <Field
          label="Pas par jour"
          keyboardType="number-pad"
          value={stepsTarget}
          onChangeText={setStepsTarget}
        />
        <View style={styles.macroInfo}>
          <Text style={styles.muted}>Macros ≈ {macroKcal} kcal (4/4/9)</Text>
          <Button label="Utiliser" variant="ghost" small onPress={applyMacroCalories} />
        </View>
        <Button label="Enregistrer les objectifs" variant="success" onPress={save} loading={saving} />
      </Card>

      <SectionTitle>Pas & activités (Health Connect)</SectionTitle>
      <Card>
        <Text style={styles.text}>
          Les pas et les activités viennent de Health Connect. Pour ceux de ta Galaxy Watch : Samsung Health →
          Paramètres → Health Connect → autorise Samsung Health à y écrire les pas, les activités, la distance, les
          calories et la fréquence cardiaque.
        </Text>
        <Button
          label="Autoriser FitTracker (pas & activités)"
          onPress={async () => {
            const s = await requestStepsAccess();
            Alert.alert(
              'Health Connect',
              s === 'ok'
                ? 'Accès autorisé ✅'
                : s === 'unavailable'
                  ? "Health Connect n'est pas installé sur ce téléphone."
                  : s === 'update_required'
                    ? 'Health Connect doit être mis à jour.'
                    : "Accès non accordé. Tu peux l'activer dans Health Connect → Autorisations des applis."
            );
          }}
          style={styles.hcBtn}
        />
        <Button label="Ouvrir Health Connect" variant="secondary" onPress={openHealthConnect} />
      </Card>

      <WatchStatus />

      <BackupSection />

      <SectionTitle>Export brut</SectionTitle>
      <Card>
        <Text style={styles.text}>
          Fichiers bruts pour un ordinateur (base SQLite ou JSON lisible). Pour changer de téléphone, utilise plutôt
          « Sauvegarder maintenant » ci-dessus.
        </Text>
        {stats ? (
          <Text style={styles.stats}>
            {stats.workouts} séances · {stats.sets} séries · {stats.nutrition_logs} aliments · {stats.routines} routines · {stats.step_days} jours de pas · {stats.health_activities} activités synchronisées
          </Text>
        ) : null}
        <Button
          label="💾 Exporter fittracker.db"
          onPress={exportDatabase}
          loading={exporting === 'db'}
          disabled={exporting !== null && exporting !== 'db'}
          style={styles.exportBtn}
        />
        <Button
          label="📄 Exporter en JSON"
          variant="secondary"
          onPress={exportJson}
          loading={exporting === 'json'}
          disabled={exporting !== null && exporting !== 'json'}
        />
      </Card>

      <Text style={styles.footer}>FitTracker 1.25.0 · 100 % hors-ligne · SQLite (WAL)</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  linkEmoji: { fontSize: 24 },
  linkBody: { flex: 1 },
  linkTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  linkSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  row: { flexDirection: 'row' },
  cell: { flex: 1, marginRight: 6 },
  cellLast: { marginRight: 0 },
  macroInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  muted: { color: colors.textMuted, fontSize: 13 },
  text: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  stats: { color: colors.accent, fontSize: 13, fontWeight: '600', marginVertical: spacing.md },
  exportBtn: { marginBottom: spacing.sm },
  hintSmall: { color: colors.textDim, fontSize: 11, marginBottom: spacing.sm, marginTop: -2 },
  hcBtn: { marginTop: spacing.md, marginBottom: spacing.sm },
  footer: { color: colors.textDim, fontSize: 12, textAlign: 'center', marginTop: spacing.md },
});
