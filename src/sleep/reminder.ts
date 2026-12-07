import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { bedtimeFor, minutesToClock, SleepPrefs } from './sleep';

/** Rappel quotidien de l'heure du coucher (notification locale, aucune connexion requise). */

const CHANNEL = 'sommeil';
const TAG = 'fittracker-coucher';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Rappel du coucher',
    importance: Notifications.AndroidImportance.DEFAULT,
    vibrationPattern: [0, 120, 80, 120],
  });
}

async function cancelExisting() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => (n.content.data as any)?.tag === TAG)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );
}

/** Heure (minutes depuis minuit) à laquelle le rappel part. */
export const reminderMinutes = (p: SleepPrefs) => (((bedtimeFor(p) - p.reminderBefore) % 1440) + 1440) % 1440;

/**
 * Programme (ou annule) le rappel selon les réglages.
 * Renvoie false si la permission de notifier est refusée.
 */
export async function applyBedtimeReminder(p: SleepPrefs): Promise<boolean> {
  try {
    await cancelExisting();
    if (!p.reminder) return true;
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return false;
    await ensureChannel();
    const at = reminderMinutes(p);
    await Notifications.scheduleNotificationAsync({
      content: {
        title: '😴 Bientôt l’heure de dormir',
        body: `Coucher conseillé à ${minutesToClock(bedtimeFor(p))} pour ${Math.floor(p.goalMin / 60)} h ${String(p.goalMin % 60).padStart(2, '0')} de sommeil. Pose le téléphone, on récupère !`,
        data: { tag: TAG },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: Math.floor(at / 60),
        minute: at % 60,
        channelId: CHANNEL,
      },
    });
    return true;
  } catch (e) {
    console.warn('Bedtime reminder error', e);
    return false;
  }
}
