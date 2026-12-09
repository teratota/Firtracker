import { Storage } from 'expo-sqlite/kv-store';
import type { Pain } from './zones';

const KEY = 'fittracker.pains';

export function readPains(): Pain[] {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function savePains(list: Pain[]) {
  Storage.setItemSync(KEY, JSON.stringify(list));
}

export const activePains = () => readPains().filter((p) => !p.healed);
