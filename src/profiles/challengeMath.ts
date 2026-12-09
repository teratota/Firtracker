/** Défis entre profils : classement par critère et points de la semaine. Sans dépendance. */

export type ChallengeMetric = 'workouts' | 'minutes' | 'steps' | 'water' | 'logged';

export const METRICS: { key: ChallengeMetric; label: string; emoji: string; unit: string }[] = [
  { key: 'workouts', label: 'Séances', emoji: '🏋️', unit: '' },
  { key: 'minutes', label: "Minutes d'entraînement", emoji: '⏱️', unit: 'min' },
  { key: 'steps', label: 'Pas', emoji: '👟', unit: '' },
  { key: 'water', label: 'Jours à l’objectif d’eau', emoji: '💧', unit: 'j' },
  { key: 'logged', label: 'Jours avec repas notés', emoji: '🍽️', unit: 'j' },
];

export interface ProfileScore {
  id: string;
  name: string;
  emoji: string;
  values: Record<ChallengeMetric, number>;
}

export interface Ranking {
  metric: (typeof METRICS)[number];
  rows: { id: string; value: number; rank: number }[];
}

/** Un critère ne compte que si au moins deux profils ont une valeur (ex. les pas, lus sur le téléphone du principal). */
export function rankings(scores: ProfileScore[]): Ranking[] {
  const out: Ranking[] = [];
  for (const metric of METRICS) {
    const withData = scores.filter((s) => s.values[metric.key] > 0);
    if (scores.length < 2 || withData.length < 2) continue;
    const sorted = [...scores].sort((a, b) => b.values[metric.key] - a.values[metric.key]);
    const rows = sorted.map((s) => ({
      id: s.id,
      value: s.values[metric.key],
      rank: 1 + sorted.filter((x) => x.values[metric.key] > s.values[metric.key]).length,
    }));
    out.push({ metric, rows });
  }
  return out;
}

/** Points : 3 au 1er, 2 au 2e, 1 au 3e de chaque critère (0 si valeur nulle). */
export function totalPoints(r: Ranking[]): Record<string, number> {
  const pts: Record<string, number> = {};
  for (const x of r)
    for (const row of x.rows) pts[row.id] = (pts[row.id] ?? 0) + (row.value > 0 ? Math.max(0, 4 - row.rank) : 0);
  return pts;
}
