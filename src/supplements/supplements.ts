import { getDb } from '../db/database';
import { cancelTag, ensureChannel, ensureNotifyPermission, scheduleDaily } from '../notify';
import { shiftDay } from '../sleep/sleep';
import { isoDaysAgo, todayISO } from '../utils/format';
import { supplementStreak } from './streak';

/** Compléments et médicaments : prises du jour à cocher, série de jours, rappels. */

export type SupplementKind = 'complément' | 'médicament';

/** Moments de prise, avec l'heure du rappel. */
export const SLOTS = [
  { id: 'matin', label: 'Matin', emoji: '🌅', h: 8, m: 0 },
  { id: 'midi', label: 'Midi', emoji: '☀️', h: 12, m: 30 },
  { id: 'soir', label: 'Soir', emoji: '🌆', h: 19, m: 30 },
  { id: 'coucher', label: 'Coucher', emoji: '🌙', h: 22, m: 30 },
] as const;
export type SlotId = (typeof SLOTS)[number]['id'];

export interface Supplement {
  id: number;
  name: string;
  dose: string | null;
  kind: SupplementKind;
  slots: SlotId[];
  reminder: boolean;
}

export const PRESETS: { name: string; dose: string; slots: SlotId[] }[] = [
  { name: 'Créatine', dose: '5 g', slots: ['matin'] },
  { name: 'Vitamine D', dose: '1 000 UI', slots: ['matin'] },
  { name: 'Oméga-3', dose: '1 g', slots: ['midi'] },
  { name: 'Magnésium', dose: '300 mg', slots: ['coucher'] },
  { name: 'Whey', dose: '30 g', slots: ['soir'] },
  { name: 'Fer', dose: '', slots: ['matin'] },
];

interface Row {
  id: number;
  name: string;
  dose: string | null;
  kind: string;
  slots_json: string;
  reminder: number;
}

const toSupplement = (r: Row): Supplement => ({
  id: r.id,
  name: r.name,
  dose: r.dose,
  kind: r.kind === 'médicament' ? 'médicament' : 'complément',
  slots: (JSON.parse(r.slots_json) as SlotId[]).filter((s) => SLOTS.some((x) => x.id === s)),
  reminder: !!r.reminder,
});

export async function getSupplements(): Promise<Supplement[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<Row>('SELECT * FROM supplements WHERE active = 1 ORDER BY id ASC');
  return rows.map(toSupplement);
}

export async function saveSupplement(s: Omit<Supplement, 'id'> & { id?: number }): Promise<number> {
  const db = await getDb();
  const slots = JSON.stringify(SLOTS.map((x) => x.id).filter((id) => s.slots.includes(id)));
  let id = s.id ?? 0;
  if (s.id) {
    await db.runAsync('UPDATE supplements SET name = ?, dose = ?, kind = ?, slots_json = ?, reminder = ? WHERE id = ?', [
      s.name,
      s.dose,
      s.kind,
      slots,
      s.reminder ? 1 : 0,
      s.id,
    ]);
  } else {
    const res = await db.runAsync(
      'INSERT INTO supplements (name, dose, kind, slots_json, reminder, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [s.name, s.dose, s.kind, slots, s.reminder ? 1 : 0, new Date().toISOString()]
    );
    id = res.lastInsertRowId;
  }
  await applySupplementReminders();
  return id;
}

/** Archive (l'historique des prises est gardé). */
export async function archiveSupplement(id: number) {
  const db = await getDb();
  await db.runAsync('UPDATE supplements SET active = 0 WHERE id = ?', [id]);
  await applySupplementReminders();
}

export async function getIntakes(date: string): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ supplement_id: number; slot: string }>(
    'SELECT supplement_id, slot FROM supplement_intakes WHERE date = ?',
    [date]
  );
  return new Set(rows.map((r) => `${r.supplement_id}:${r.slot}`));
}

export async function setIntake(id: number, date: string, slot: SlotId, taken: boolean) {
  const db = await getDb();
  if (taken)
    await db.runAsync('INSERT OR IGNORE INTO supplement_intakes (supplement_id, date, slot, at) VALUES (?, ?, ?, ?)', [
      id,
      date,
      slot,
      new Date().toISOString(),
    ]);
  else await db.runAsync('DELETE FROM supplement_intakes WHERE supplement_id = ? AND date = ? AND slot = ?', [id, date, slot]);
}

/** Série de jours où toutes les prises du complément ont été cochées. */
export async function getStreaks(list: Supplement[]): Promise<Record<number, number>> {
  if (!list.length) return {};
  const db = await getDb();
  const rows = await db.getAllAsync<{ supplement_id: number; date: string; n: number }>(
    'SELECT supplement_id, date, COUNT(*) AS n FROM supplement_intakes WHERE date >= ? GROUP BY supplement_id, date',
    [isoDaysAgo(400)]
  );
  const out: Record<number, number> = {};
  for (const s of list) {
    const need = Math.max(1, s.slots.length);
    const done = new Set(rows.filter((r) => r.supplement_id === s.id && r.n >= need).map((r) => r.date));
    out[s.id] = supplementStreak(done, todayISO(), shiftDay);
  }
  return out;
}

const tagOf = (slot: SlotId) => `fittracker-complement-${slot}`;

/** Un rappel par moment de la journée, qui liste les compléments concernés. */
export async function applySupplementReminders(): Promise<boolean> {
  await Promise.all(SLOTS.map((s) => cancelTag(tagOf(s.id))));
  const list = (await getSupplements()).filter((s) => s.reminder);
  if (!list.length) return true;
  if (!(await ensureNotifyPermission())) return false;
  await ensureChannel('complements', 'Compléments et médicaments');
  for (const slot of SLOTS) {
    const names = list.filter((s) => s.slots.includes(slot.id)).map((s) => (s.dose ? `${s.name} (${s.dose})` : s.name));
    if (!names.length) continue;
    await scheduleDaily(tagOf(slot.id), 'complements', slot.h, slot.m, `💊 ${slot.label} : à prendre`, names.join(', '));
  }
  return true;
}
