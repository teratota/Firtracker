/**
 * Forme du jour, partie cardiaque : fréquence cardiaque au repos (FC repos) et variabilité
 * (VFC, RMSSD) comparées à ta moyenne des 30 derniers jours. Sans dépendance.
 */

export interface HeartDay {
  date: string;
  rhr: number | null;
  hrv: number | null;
}

export interface HeartSignal {
  /** 0 (mauvais) à 1 (excellent) ; null si pas assez de données. */
  hrvPart: number | null;
  rhrPart: number | null;
  rhr: number | null;
  hrv: number | null;
  rhrBase: number | null;
  hrvBase: number | null;
  note: string | null;
}

const mean = (xs: number[]) => xs.reduce((t, x) => t + x, 0) / xs.length;
const sd = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((t, x) => t + (x - m) ** 2, 0) / Math.max(1, xs.length - 1));
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Écart à la moyenne, en écarts-types (plancher pour éviter les sur-réactions). */
function z(value: number, history: number[], minSd: number): number {
  return (value - mean(history)) / Math.max(minSd, sd(history));
}

/**
 * `days` triés du plus ancien au plus récent, le dernier étant aujourd'hui.
 * Il faut au moins 5 jours d'historique pour comparer.
 */
export function heartSignal(days: HeartDay[]): HeartSignal | null {
  if (!days.length) return null;
  const today = days[days.length - 1];
  const past = days.slice(0, -1).slice(-30);
  const hrvHist = past.map((d) => d.hrv).filter((x): x is number => x !== null && x > 0);
  const rhrHist = past.map((d) => d.rhr).filter((x): x is number => x !== null && x > 0);
  let hrvPart: number | null = null;
  let rhrPart: number | null = null;
  if (today.hrv && hrvHist.length >= 5) hrvPart = clamp01(0.6 + z(today.hrv, hrvHist, 3) * 0.25);
  if (today.rhr && rhrHist.length >= 5) rhrPart = clamp01(0.6 - z(today.rhr, rhrHist, 1.5) * 0.25);
  if (hrvPart === null && rhrPart === null) return null;
  const rhrBase = rhrHist.length ? Math.round(mean(rhrHist)) : null;
  const hrvBase = hrvHist.length ? Math.round(mean(hrvHist)) : null;
  const notes: string[] = [];
  if (rhrPart !== null && today.rhr && rhrBase) {
    const d = Math.round(today.rhr - rhrBase);
    if (d >= 4) notes.push(`FC repos ${Math.round(today.rhr)} bpm, ${d} au-dessus de ta moyenne (fatigue, stress ou début de rhume ?)`);
    else if (d <= -3) notes.push(`FC repos basse (${Math.round(today.rhr)} bpm) : bon signe`);
  }
  if (hrvPart !== null && today.hrv && hrvBase) {
    const pct = Math.round(((today.hrv - hrvBase) / hrvBase) * 100);
    if (pct <= -15) notes.push(`VFC ${Math.round(today.hrv)} ms, ${-pct} % sous ta moyenne`);
    else if (pct >= 10) notes.push(`VFC ${Math.round(today.hrv)} ms, au-dessus de ta moyenne`);
  }
  return { hrvPart, rhrPart, rhr: today.rhr, hrv: today.hrv, rhrBase, hrvBase, note: notes.length ? notes.join(' · ') : null };
}

/** FC repos estimée à partir des mesures de la nuit : moyenne des 10 % les plus basses. */
export function restingFromSamples(bpm: number[]): number | null {
  const xs = bpm.filter((x) => x > 30 && x < 140).sort((a, b) => a - b);
  if (xs.length < 20) return null;
  const low = xs.slice(0, Math.max(3, Math.round(xs.length * 0.1)));
  return Math.round(mean(low) * 10) / 10;
}
