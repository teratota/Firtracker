/**
 * Micronutriments : apports de référence (ANSES, adultes) et analyse des 7 derniers jours.
 * Sans dépendance (testé par scripts/test-micros.ts).
 */

export type MicroKey = 'fibres' | 'fer' | 'calcium' | 'magnesium' | 'potassium' | 'vitC' | 'vitD' | 'vitB12' | 'sel';
export type Micros = Partial<Record<MicroKey, number>>;
type Sex = 'homme' | 'femme' | null;

export interface MicroDef {
  key: MicroKey;
  label: string;
  unit: string;
  dec: number;
  /** Référence journalière ; pour le sel, c'est un maximum. */
  ref: (sex: Sex) => number;
  limit?: boolean;
  /** Aliments courants qui en apportent beaucoup. */
  sources: string;
}

export const MICROS: MicroDef[] = [
  { key: 'fibres', label: 'Fibres', unit: 'g', dec: 0, ref: () => 30, sources: 'légumineuses, pain complet, flocons d’avoine, fruits et légumes' },
  { key: 'fer', label: 'Fer', unit: 'mg', dec: 1, ref: (s) => (s === 'femme' ? 16 : 11), sources: 'lentilles, boudin noir, viande rouge, moules, tofu' },
  { key: 'calcium', label: 'Calcium', unit: 'mg', dec: 0, ref: () => 950, sources: 'yaourts, fromages, eaux calciques, amandes, chou' },
  { key: 'magnesium', label: 'Magnésium', unit: 'mg', dec: 0, ref: (s) => (s === 'femme' ? 300 : 380), sources: 'chocolat noir, oléagineux, céréales complètes, légumineuses' },
  { key: 'potassium', label: 'Potassium', unit: 'mg', dec: 0, ref: () => 3500, sources: 'banane, pomme de terre, légumes secs, épinards' },
  { key: 'vitC', label: 'Vitamine C', unit: 'mg', dec: 0, ref: () => 110, sources: 'kiwi, agrumes, poivron, brocoli' },
  { key: 'vitD', label: 'Vitamine D', unit: 'µg', dec: 1, ref: () => 15, sources: 'poissons gras (sardine, maquereau), œufs ; souvent une supplémentation en hiver' },
  { key: 'vitB12', label: 'Vitamine B12', unit: 'µg', dec: 1, ref: () => 4, sources: 'viande, poisson, œufs, produits laitiers' },
  { key: 'sel', label: 'Sel', unit: 'g', dec: 1, ref: () => 6, limit: true, sources: 'à limiter : plats préparés, charcuterie, fromages, pain' },
];

/** Extrait les micronutriments d'un jeu de valeurs (Ciqual, étiquette, Open Food Facts), multipliés par k. */
export function microsOf(n: Partial<Record<string, number | null>> | null | undefined, k = 1): Micros | undefined {
  if (!n) return undefined;
  const out: Micros = {};
  for (const m of MICROS) {
    const v = n[m.key];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[m.key] = Math.round(v * k * 1000) / 1000;
  }
  return Object.keys(out).length ? out : undefined;
}

export interface DayMicros {
  date: string;
  /** Calories totales du jour. */
  kcal: number;
  /** Calories des aliments dont on connaît les micronutriments. */
  knownKcal: number;
  micros: Micros;
}

export interface MicroStatus {
  def: MicroDef;
  ref: number;
  /** Apport moyen estimé par jour. */
  avg: number;
  pct: number;
  /** Jours sous 70 % de la référence (au-dessus du maximum pour le sel). */
  badDays: number;
  days: number;
}

/**
 * Les jours trop peu renseignés (< 800 kcal ou < 60 % des calories avec micronutriments connus)
 * sont ignorés ; les autres sont extrapolés à 100 % des calories.
 */
export function analyzeMicros(days: DayMicros[], sex: Sex): MicroStatus[] {
  const ok = days.filter((d) => d.kcal >= 800 && d.knownKcal / d.kcal >= 0.6);
  if (ok.length < 2) return [];
  return MICROS.map((def) => {
    const ref = def.ref(sex);
    const vals = ok.map((d) => (d.micros[def.key] ?? 0) * (d.kcal / d.knownKcal));
    const avg = vals.reduce((t, v) => t + v, 0) / vals.length;
    const badDays = vals.filter((v) => (def.limit ? v > ref : v < ref * 0.7)).length;
    return { def, ref, avg, pct: Math.round((avg / ref) * 100), badDays, days: ok.length };
  });
}

const severity = (m: MicroStatus) => (m.def.limit ? m.pct - 100 : 100 - m.pct);

/** Les manques (ou excès de sel) les plus marqués, pour une phrase d'accroche. */
export function worstMicros(list: MicroStatus[], n = 2): MicroStatus[] {
  return list
    .filter((m) => m.badDays >= Math.ceil(m.days / 2))
    .sort((a, b) => severity(b) - severity(a))
    .slice(0, n);
}
