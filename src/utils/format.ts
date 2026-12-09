const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const SHORT_MONTHS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

const pad =(n: number): string => (n < 10 ? `0${n}` : String(n));

/** Date locale du jour au format ISO YYYY-MM-DD (sans décalage UTC). */
export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Date locale d'il y a `n` jours (négatif = dans le futur), au format YYYY-MM-DD. */
export function isoDaysAgo(n: number, from: Date = new Date()): string {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() - n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map((p) => parseInt(p, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Ex. : "Mardi 1 décembre 2026" */
export function formatLongDate(iso: string): string {
  const d = parseISO(iso);
  const day = DAYS[d.getDay()];
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Ex. : "1 déc." ou "Aujourd'hui" / "Hier" */
export function formatShortDate(iso: string): string {
  const today = todayISO();
  if (iso === today) return "Aujourd'hui";
  const t = parseISO(today);
  t.setDate(t.getDate() - 1);
  const yesterday = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  if (iso === yesterday) return 'Hier';
  const d = parseISO(iso);
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
}

/** Convertit une saisie utilisateur ("12,5", "80") en nombre ou null. */
export function parseDecimal(value: string): number | null {
  const cleaned = value.replace(',', '.').trim();
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function parseInteger(value: string): number | null {
  const n = parseDecimal(value);
  return n === null ? null : Math.round(n);
}

export function numToInput(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/** Arrondi d'affichage : 0 ou 1 décimale selon la valeur. */
export function fmt(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

/** Date courte sans « Aujourd'hui / Hier » : « lun. 7 déc. ». */
export function formatDayMonth(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}
