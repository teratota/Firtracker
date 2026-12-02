import Storage from 'expo-sqlite/kv-store';

/**
 * Thème de l'application (mode + couleur d'accent), personnalisable dans Réglages → Apparence.
 * Les préférences sont lues de façon synchrone au démarrage (avant la création des styles),
 * puis l'appli est rechargée quand on applique un nouveau thème.
 */

export type ThemeMode = 'dark' | 'amoled' | 'light';

export interface ThemePrefs {
  mode: ThemeMode;
  accent: string; // clé de ACCENTS
}

export const MODES: { key: ThemeMode; name: string }[] = [
  { key: 'dark', name: 'Sombre' },
  { key: 'amoled', name: 'Noir AMOLED' },
  { key: 'light', name: 'Clair' },
];

/** Couleurs d'accent : [variante thème sombre, variante thème clair (plus foncée, lisible sur blanc)]. */
export const ACCENTS: { key: string; name: string; dark: string; light: string }[] = [
  { key: 'sky', name: 'Bleu ciel', dark: '#38bdf8', light: '#0284c7' },
  { key: 'indigo', name: 'Indigo', dark: '#818cf8', light: '#4f46e5' },
  { key: 'violet', name: 'Violet', dark: '#a78bfa', light: '#7c3aed' },
  { key: 'pink', name: 'Rose', dark: '#f472b6', light: '#db2777' },
  { key: 'red', name: 'Rouge', dark: '#f87171', light: '#dc2626' },
  { key: 'orange', name: 'Orange', dark: '#fb923c', light: '#ea580c' },
  { key: 'yellow', name: 'Jaune', dark: '#facc15', light: '#ca8a04' },
  { key: 'emerald', name: 'Émeraude', dark: '#34d399', light: '#059669' },
  { key: 'teal', name: 'Turquoise', dark: '#2dd4bf', light: '#0d9488' },
];

const BASES: Record<ThemeMode, Record<string, string>> = {
  dark: {
    background: '#101416',
    card: '#1b1d21',
    cardAlt: '#2a2c31',
    border: '#2e3136',
    text: '#f5f5f7',
    textMuted: '#b4b7bd',
    textDim: '#7d8188',
    success: '#22c55e',
    warning: '#f59e0b',
    danger: '#ef4444',
    carbs: '#f59e0b',
    fats: '#a78bfa',
  },
  amoled: {
    background: '#000000',
    card: '#141416',
    cardAlt: '#232327',
    border: '#26262b',
    text: '#f5f5f5',
    textMuted: '#a1a1aa',
    textDim: '#71717a',
    success: '#22c55e',
    warning: '#f59e0b',
    danger: '#ef4444',
    carbs: '#f59e0b',
    fats: '#a78bfa',
  },
  light: {
    background: '#f4f4f6',
    card: '#ffffff',
    cardAlt: '#ebebef',
    border: '#e1e1e6',
    text: '#111114',
    textMuted: '#55575e',
    textDim: '#8e9097',
    success: '#16a34a',
    warning: '#d97706',
    danger: '#dc2626',
    carbs: '#d97706',
    fats: '#7c3aed',
  },
};

export const DEFAULT_THEME: ThemePrefs = { mode: 'dark', accent: 'sky' };
const KEY = 'fittracker.theme';

/** Couleur de texte lisible sur un fond donné (noir bleuté ou blanc). */
export function readableOn(hex: string): string {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.35 ? '#0b1220' : '#ffffff';
}

export function alpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${a})`;
}

export function buildColors(p: ThemePrefs) {
  const base = BASES[p.mode] ?? BASES.dark;
  const acc = ACCENTS.find((a) => a.key === p.accent) ?? ACCENTS[0];
  const accent = p.mode === 'light' ? acc.light : acc.dark;
  return {
    background: base.background,
    card: base.card,
    cardAlt: base.cardAlt,
    border: base.border,
    accent,
    success: base.success,
    warning: base.warning,
    danger: base.danger,
    text: base.text,
    textMuted: base.textMuted,
    textDim: base.textDim,
    protein: accent,
    carbs: base.carbs,
    fats: base.fats,
    calories: base.success,
    /** Texte posé sur un fond accent / succès. */
    onAccent: readableOn(accent),
    onSuccess: readableOn(base.success),
    accentSoft: alpha(accent, 0.15),
    successSoft: alpha(base.success, 0.12),
    warningSoft: alpha(base.warning, 0.12),
    overlay: p.mode === 'light' ? 'rgba(15,23,42,0.45)' : 'rgba(0,0,0,0.6)',
    /** Halo d'ambiance en haut des écrans (façon Samsung Health) : doré + accent. */
    glowWarm: p.mode === 'light' ? '#E8B04A' : '#B8861F',
    glowWarmOpacity: p.mode === 'light' ? 0.35 : p.mode === 'amoled' ? 0.4 : 0.55,
    glowAccent: accent,
    glowBase: p.mode === 'light' ? '#cfe3dc' : '#1d3a33',
    /** Barre d'onglets flottante. */
    tabBar: p.mode === 'light' ? 'rgba(255,255,255,0.94)' : p.mode === 'amoled' ? 'rgba(28,28,31,0.95)' : 'rgba(38,40,44,0.95)',
    tabActive: p.mode === 'light' ? 'rgba(17,17,20,0.08)' : 'rgba(255,255,255,0.13)',
  };
}

export type Colors = ReturnType<typeof buildColors>;

export function readThemePrefs(): ThemePrefs {
  try {
    const raw = Storage.getItemSync(KEY);
    if (!raw) return DEFAULT_THEME;
    const p = JSON.parse(raw) as Partial<ThemePrefs>;
    const mode = MODES.some((m) => m.key === p.mode) ? (p.mode as ThemeMode) : DEFAULT_THEME.mode;
    const accent = ACCENTS.some((a) => a.key === p.accent) ? (p.accent as string) : DEFAULT_THEME.accent;
    return { mode, accent };
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveThemePrefs(p: ThemePrefs): void {
  Storage.setItemSync(KEY, JSON.stringify(p));
}

/** Thème actif (lu au démarrage). */
export const themePrefs = readThemePrefs();
export const isLight = themePrefs.mode === 'light';
export const colors: Colors = buildColors(themePrefs);

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
};

export const radius = {
  sm: 12,
  md: 18,
  lg: 28,
  pill: 999,
};

/* ------------------------- Animation de démarrage ------------------------- */

const SPLASH_KEY = 'fittracker.splash';

export function readSplashEnabled(): boolean {
  try {
    return Storage.getItemSync(SPLASH_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveSplashEnabled(on: boolean): void {
  Storage.setItemSync(SPLASH_KEY, on ? '1' : '0');
}
