/** Série de jours complets (toutes les prises faites), sans dépendance. */

/** `daysDone` : dates (AAAA-MM-JJ) où toutes les prises ont été cochées ; `today` exclu s'il n'est pas complet. */
export function supplementStreak(daysDone: Set<string>, today: string, shift: (iso: string, d: number) => string): number {
  let d = daysDone.has(today) ? today : shift(today, -1);
  let n = 0;
  while (daysDone.has(d)) {
    n++;
    d = shift(d, -1);
  }
  return n;
}
