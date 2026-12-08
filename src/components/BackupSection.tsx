import React, { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Button, Card, SectionTitle } from './ui';
import {
  AutoBackupState,
  backupSummary,
  disableAutoBackup,
  enableAutoBackup,
  pickBackup,
  readAutoBackup,
  restoreBackup,
  runAutoBackup,
  shareBackup,
} from '../backup/backup';
import { colors, spacing } from '../theme';

/** Réglages → Sauvegarde : fichier complet, restauration et sauvegarde automatique hebdomadaire. */
export default function BackupSection({ onRestored }: { onRestored?: () => void }) {
  const [busy, setBusy] = useState<'share' | 'restore' | 'auto' | null>(null);
  const [auto, setAuto] = useState<AutoBackupState>({ dirUri: null, last: null });

  const refresh = useCallback(() => {
    readAutoBackup().then(setAuto).catch(() => undefined);
  }, []);
  useEffect(refresh, [refresh]);

  const doShare = async () => {
    setBusy('share');
    try {
      await shareBackup();
    } catch (e) {
      Alert.alert('Sauvegarde', `La sauvegarde a échoué.\n${String(e)}`);
    } finally {
      setBusy(null);
    }
  };

  const doRestore = async () => {
    try {
      const b = await pickBackup();
      if (!b) return;
      Alert.alert(
        'Restaurer cette sauvegarde ?',
        `Du ${new Date(b.exported_at).toLocaleString('fr-FR')}\n${backupSummary(b)}\n\nToutes les données actuelles de l'appli seront remplacées.`,
        [
          { text: 'Annuler', style: 'cancel' },
          {
            text: 'Restaurer',
            style: 'destructive',
            onPress: async () => {
              setBusy('restore');
              try {
                await restoreBackup(b);
                onRestored?.();
                Alert.alert('Restauration terminée', 'Ferme complètement FitTracker puis rouvre-le pour tout recharger.');
              } catch (e) {
                Alert.alert('Restauration', `La restauration a échoué.\n${String(e)}`);
              } finally {
                setBusy(null);
              }
            },
          },
        ]
      );
    } catch (e: any) {
      Alert.alert('Restauration', e?.message ?? String(e));
    }
  };

  const toggleAuto = async () => {
    setBusy('auto');
    try {
      if (auto.dirUri) {
        await disableAutoBackup();
      } else {
        const r = await enableAutoBackup();
        if (!r) return;
        Alert.alert('Sauvegarde automatique activée', 'Une première sauvegarde vient d’être créée dans ce dossier. Ensuite : une par semaine, les 6 dernières sont gardées.');
      }
    } catch (e) {
      Alert.alert('Sauvegarde automatique', String(e));
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const folder = auto.dirUri ? decodeURIComponent(auto.dirUri).split(/[:/]/).filter(Boolean).pop() : null;

  return (
    <>
      <SectionTitle>Sauvegarde</SectionTitle>
      <Card>
        <Text style={styles.text}>
          Tout est stocké sur ce téléphone. Une sauvegarde contient séances, repas, nuits, pesées, photos, réglages et mascotte
          (jamais tes clés d’IA). Elle se restaure sur un autre téléphone ou après une réinstallation.
        </Text>
        <Button label="💾 Sauvegarder maintenant" onPress={doShare} loading={busy === 'share'} style={styles.btn} />
        <Button label="📥 Restaurer une sauvegarde" variant="secondary" onPress={doRestore} loading={busy === 'restore'} style={styles.btn} />
        <View style={styles.auto}>
          <Text style={styles.autoTitle}>Sauvegarde automatique chaque semaine</Text>
          <Text style={styles.small}>
            {auto.dirUri
              ? `Dossier « ${folder} » · dernière : ${auto.last ? new Date(auto.last).toLocaleDateString('fr-FR') : 'jamais'}`
              : 'Choisis un dossier du téléphone (Documents, Téléchargements…) : une copie y est écrite chaque semaine.'}
          </Text>
          <View style={styles.row}>
            <Button
              label={auto.dirUri ? 'Désactiver' : 'Choisir le dossier'}
              variant={auto.dirUri ? 'ghost' : 'primary'}
              small
              onPress={toggleAuto}
              loading={busy === 'auto'}
            />
            {auto.dirUri ? (
              <Button
                label="Sauvegarder maintenant"
                variant="secondary"
                small
                onPress={async () => {
                  setBusy('auto');
                  const ok = await runAutoBackup(true);
                  setBusy(null);
                  refresh();
                  if (!ok) Alert.alert('Sauvegarde', "Impossible d'écrire dans ce dossier : choisis-le à nouveau.");
                }}
              />
            ) : null}
          </View>
        </View>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  text: { color: colors.textMuted, fontSize: 14, lineHeight: 20, marginBottom: spacing.sm },
  btn: { marginBottom: spacing.sm },
  auto: { marginTop: spacing.sm, gap: 6 },
  autoTitle: { color: colors.text, fontWeight: '700' },
  small: { color: colors.textDim, fontSize: 12 },
  row: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
