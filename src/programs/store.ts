import { Storage } from 'expo-sqlite/kv-store';
import type { ProgramProgress } from './programs';

const KEY = 'fittracker.program';

export async function readProgram(): Promise<ProgramProgress | null> {
  try {
    const raw = await Storage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function saveProgram(p: ProgramProgress | null) {
  if (p) await Storage.setItem(KEY, JSON.stringify(p));
  else await Storage.removeItem(KEY);
  // Le widget « séance du jour » suit le programme (import différé : le widget importe ce module).
  require('../widget/widgetTask')
    .refreshWidget()
    .catch(() => undefined);
}

/** Marque une séance du programme comme faite. */
export async function markProgramSession(key: string) {
  const p = await readProgram();
  if (!p || p.done.includes(key)) return;
  await saveProgram({ ...p, done: [...p.done, key] });
}
