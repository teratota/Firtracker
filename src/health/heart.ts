import { readRecords } from 'react-native-health-connect';
import { getDb, getSleepNights } from '../db/database';
import { isoDaysAgo, todayISO } from '../utils/format';
import { ensureClient, getGrantedReadTypes } from './steps';
import { HeartDay, restingFromSamples } from './readiness';

/**
 * FC repos et VFC lues dans Health Connect (Samsung Health, Fitbit, Garmin…).
 * Sans enregistrement « FC repos », on l'estime à partir des mesures de FC pendant la nuit.
 */

const localDate = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

async function readAll(type: any, startTime: string, endTime: string): Promise<any[]> {
  const out: any[] = [];
  let pageToken: string | undefined;
  for (let i = 0; i < 20; i++) {
    const res: any = await readRecords(type, { timeRangeFilter: { operator: 'between', startTime, endTime }, pageToken } as any);
    out.push(...(res.records ?? []));
    pageToken = res.pageToken || undefined;
    if (!pageToken) break;
  }
  return out;
}

export async function syncHeart(days = 35): Promise<number> {
  if ((await ensureClient()) !== 'ok') return 0;
  const granted = await getGrantedReadTypes();
  const start = new Date(Date.now() - days * 86400000).toISOString();
  const end = new Date().toISOString();
  const rhr = new Map<string, number[]>();
  const hrv = new Map<string, number[]>();
  const push = (m: Map<string, number[]>, d: string, v: number) => m.set(d, [...(m.get(d) ?? []), v]);

  if (granted.has('RestingHeartRate')) {
    for (const r of await readAll('RestingHeartRate', start, end)) if (r.beatsPerMinute) push(rhr, localDate(r.time), r.beatsPerMinute);
  }
  if (granted.has('HeartRateVariabilityRmssd')) {
    for (const r of await readAll('HeartRateVariabilityRmssd', start, end))
      if (r.heartRateVariabilityMillis) push(hrv, localDate(r.time), r.heartRateVariabilityMillis);
  }
  // Repli : FC pendant la nuit principale de chaque jour.
  if (granted.has('HeartRate')) {
    const nights = (await getSleepNights(isoDaysAgo(days), todayISO())).filter((n) => !n.nap);
    const db = await getDb();
    const known = new Set(
      (await db.getAllAsync<{ date: string }>('SELECT date FROM heart_daily WHERE rhr IS NOT NULL')).map((r) => r.date)
    );
    const recent = isoDaysAgo(1);
    for (const n of nights) {
      // Les nuits déjà calculées ne sont relues que pour hier et aujourd'hui.
      if (rhr.has(n.date) || (known.has(n.date) && n.date < recent)) continue;
      try {
        const recs = await readAll('HeartRate', n.start_time, n.end_time);
        const bpm = recs.flatMap((r: any) => (r.samples ?? []).map((s: any) => s.beatsPerMinute as number));
        const v = restingFromSamples(bpm);
        if (v) push(rhr, n.date, v);
      } catch {
        // nuit ignorée
      }
    }
  }
  const dates = new Set([...rhr.keys(), ...hrv.keys()]);
  if (!dates.size) return 0;
  const avg = (xs?: number[]) => (xs?.length ? Math.round((xs.reduce((t, x) => t + x, 0) / xs.length) * 10) / 10 : null);
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const d of dates) {
      await db.runAsync(
        `INSERT INTO heart_daily (date, rhr, hrv) VALUES (?, ?, ?)
         ON CONFLICT(date) DO UPDATE SET rhr = COALESCE(excluded.rhr, heart_daily.rhr), hrv = COALESCE(excluded.hrv, heart_daily.hrv)`,
        [d, avg(rhr.get(d)), avg(hrv.get(d))]
      );
    }
  });
  return dates.size;
}

export async function getHeartDays(from: string, to: string): Promise<HeartDay[]> {
  const db = await getDb();
  return db.getAllAsync<HeartDay>('SELECT date, rhr, hrv FROM heart_daily WHERE date >= ? AND date <= ? ORDER BY date ASC', [from, to]);
}
