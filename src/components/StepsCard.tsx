import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { getRecentSteps } from '../db/database';
import {
  HealthStatus,
  installHealthConnect,
  openHealthConnect,
  requestStepsAccess,
  syncSteps,
} from '../health/steps';
import { colors, radius, spacing } from '../theme';
import { formatShortDate, todayISO } from '../utils/format';
import { Button, Card, ProgressBar } from './ui';

interface Props {
  target: number;
  /** Incrémenté par l'écran parent (tirer pour rafraîchir) pour forcer une relecture. */
  refreshToken?: number;
}

const formatThousands = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');

const DAY_LETTERS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

function dayLetter(iso: string): string {
  const [y, m, d] = iso.split('-').map((v) => parseInt(v, 10));
  return DAY_LETTERS[new Date(y, m - 1, d).getDay()];
}

export default function StepsCard({ target, refreshToken = 0 }: Props) {
  const [status, setStatus] = useState<HealthStatus | null>(null);
  const [today, setToday] = useState<number>(0);
  const [week, setWeek] = useState<{ date: string; steps: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  const load = useCallback(async () => {
    const res = await syncSteps(7);
    setStatus(res.status);
    if (res.status === 'ok' && res.today !== null) {
      setToday(res.today);
      setWeek(res.week);
      setUpdatedAt(new Date());
    } else {
      // Pas d'accès : on affiche les dernières valeurs enregistrées localement.
      const cached = await getRecentSteps(7);
      const t = todayISO();
      setToday(cached.find((c) => c.date === t)?.steps ?? 0);
      setWeek([...cached].reverse());
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().catch((e) => console.warn('Steps load error', e));
    }, [load])
  );

  useEffect(() => {
    if (refreshToken > 0) load().catch((e) => console.warn('Steps load error', e));
  }, [refreshToken, load]);

  // Relecture quand on revient dans l'appli (ex. après la synchro de la montre).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') load().catch(() => undefined);
    });
    return () => sub.remove();
  }, [load]);

  const connect = async () => {
    setBusy(true);
    try {
      const s = await requestStepsAccess();
      setStatus(s);
      if (s === 'ok') await load();
    } finally {
      setBusy(false);
    }
  };

  const max = Math.max(target, ...week.map((w) => w.steps), 1);

  return (
    <Card>
      <View style={styles.header}>
        <View>
          <Text style={styles.big}>{formatThousands(today)}</Text>
          <Text style={styles.label}>pas aujourd'hui</Text>
        </View>
        <Text style={styles.icon}>👟</Text>
      </View>

      <ProgressBar label="Objectif" current={today} target={target} unit="pas" color={colors.success} />

      {week.length > 1 ? (
        <View style={styles.week}>
          {week.map((w) => {
            const h = Math.max(3, Math.round((w.steps / max) * 56));
            const reached = w.steps >= target;
            return (
              <View key={w.date} style={styles.dayCol}>
                <Text style={styles.dayValue}>{w.steps >= 1000 ? `${Math.round(w.steps / 100) / 10}k` : w.steps}</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[styles.bar, { height: h, backgroundColor: reached ? colors.success : colors.accent }]}
                  />
                </View>
                <Text style={[styles.dayLetter, w.date === todayISO() && styles.dayToday]}>{dayLetter(w.date)}</Text>
              </View>
            );
          })}
        </View>
      ) : null}

      {status === 'ok' ? (
        <Text style={styles.hint}>
          Source : Health Connect
          {updatedAt
            ? ` · mis à jour à ${updatedAt.getHours()}h${String(updatedAt.getMinutes()).padStart(2, '0')}`
            : ''}
        </Text>
      ) : null}

      {status === 'no_permission' || status === 'error' ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            {status === 'error'
              ? 'Lecture des pas impossible pour le moment.'
              : 'Autorise FitTracker à lire tes pas dans Health Connect (Samsung Health y envoie ceux de ta montre).'}
          </Text>
          <Button label="Autoriser l'accès aux pas" onPress={connect} loading={busy} />
        </View>
      ) : null}

      {status === 'unavailable' ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            Health Connect n'est pas installé sur ce téléphone. Il est nécessaire pour récupérer les pas de ta montre.
          </Text>
          <Button label="Installer Health Connect" onPress={installHealthConnect} />
        </View>
      ) : null}

      {status === 'update_required' ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>Health Connect doit être mis à jour.</Text>
          <Button label="Mettre à jour Health Connect" onPress={installHealthConnect} />
        </View>
      ) : null}

      {status === 'ok' && today === 0 ? (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            0 pas reçu pour l'instant. Vérifie dans Samsung Health → Paramètres → Health Connect que la synchronisation
            des pas est activée.
          </Text>
          <Button label="Ouvrir Health Connect" variant="secondary" small onPress={openHealthConnect} />
        </View>
      ) : null}

      {status !== null && week.length > 0 && status !== 'ok' ? (
        <Text style={styles.hint}>Dernières valeurs enregistrées · {formatShortDate(week[week.length - 1].date)}</Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  big: { color: colors.text, fontSize: 36, fontWeight: '800' },
  label: { color: colors.textMuted, fontSize: 13 },
  icon: { fontSize: 34 },
  week: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
  },
  dayCol: { alignItems: 'center', flex: 1 },
  dayValue: { color: colors.textDim, fontSize: 10, marginBottom: 2 },
  barTrack: { height: 56, justifyContent: 'flex-end' },
  bar: { width: 14, borderRadius: radius.sm },
  dayLetter: { color: colors.textMuted, fontSize: 11, marginTop: 4, fontWeight: '600' },
  dayToday: { color: colors.accent },
  hint: { color: colors.textDim, fontSize: 11, marginTop: spacing.xs },
  notice: {
    marginTop: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
  },
  noticeText: { color: colors.textMuted, fontSize: 13, marginBottom: spacing.sm, lineHeight: 18 },
});
