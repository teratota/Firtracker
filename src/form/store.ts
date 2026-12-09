import { Storage } from 'expo-sqlite/kv-store';
import type { Analysis, ExerciseId } from './analysis';

/** Résumé d'une analyse enregistrée (les images extraites restent en cache et ne sont pas gardées). */
export interface SavedFormCheck {
  id: string;
  date: string;
  exercise: ExerciseId;
  scores: number[];
  peakSpeeds: number[];
  average: number;
  cue: string;
}

const KEY = 'fittracker.formChecks';

export function readFormChecks(): SavedFormCheck[] {
  try {
    const raw = Storage.getItemSync(KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveFormCheck(a: Analysis, date: string): SavedFormCheck {
  const worst = [...a.reps].sort((x, y) => x.score - y.score)[0];
  const item: SavedFormCheck = {
    id: `${Date.now()}`,
    date,
    exercise: a.exercise,
    scores: a.reps.map((r) => r.score),
    peakSpeeds: a.reps.map((r) => r.peakSpeed),
    average: a.averageScore,
    cue: worst ? worst.cue.text : '',
  };
  Storage.setItemSync(KEY, JSON.stringify([item, ...readFormChecks()].slice(0, 40)));
  return item;
}

export function deleteFormCheck(id: string) {
  Storage.setItemSync(KEY, JSON.stringify(readFormChecks().filter((x) => x.id !== id)));
}
