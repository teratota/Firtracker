/**
 * Coach sac de frappe : rounds, repos et consignes de frappe annoncées à la voix.
 * Toute la séance est calculée à l'avance (suite d'annonces horodatées) à partir des réglages
 * et d'une graine : la même graine redonne la même séance.
 * Disciplines : boxe (anglaise, pieds-poings en option), karaté et kung-fu (techniques du wiki, voir src/martial).
 * Module pur (aucune dépendance React Native) : testé par scripts/test-boxing.ts.
 */
import { isMartialId, MARTIAL_COMBOS, TECHNIQUES } from '../martial/techniques';
import type { MartialDiscipline, MartialId } from '../martial/techniques';

export type Discipline = 'boxe' | MartialDiscipline;

export const DISCIPLINES: { id: Discipline; label: string; emoji: string; subtitle: string }[] = [
  { id: 'boxe', label: 'Boxe', emoji: '🥊', subtitle: 'Coach boxe : consignes de frappe à la voix' },
  { id: 'karate', label: 'Karaté', emoji: '🥋', subtitle: 'Techniques de karaté au sac, wiki et animations' },
  { id: 'kungfu', label: 'Kung-fu', emoji: '🐉', subtitle: 'Techniques de kung-fu au sac, wiki et animations' },
];

export type Level = 'debutant' | 'intermediaire' | 'avance';
export type Tempo = 'calme' | 'normal' | 'intense';
/** noms = jargon de club, numeros = 1, 2, 3…, simple = termes débutant (« coup de poing avant »). */
export type CallStyle = 'noms' | 'numeros' | 'simple';
/** Droitier : main gauche devant (jab = gauche). Gaucher : l'inverse. */
export type Stance = 'droitier' | 'gaucher';

/** Côté (gauche/droit) du bras ou de la jambe avant et arrière. */
export function sides(stance: Stance = 'droitier'): { av: string; ar: string } {
  return stance === 'gaucher' ? { av: 'droit', ar: 'gauche' } : { av: 'gauche', ar: 'droit' };
}

export const CALL_STYLES: { id: CallStyle; label: string; help: string }[] = [
  { id: 'simple', label: 'Termes débutant', help: 'Chaque coup est décrit : « coup de poing gauche » au lieu de jab, « coup de poing droit » au lieu de direct (inversé pour un gaucher). Idéal pour apprendre les techniques.' },
  { id: 'noms', label: 'Noms (jab, direct…)', help: 'Le vocabulaire des clubs de boxe.' },
  { id: 'numeros', label: 'Numéros (1, 2, 3…)', help: 'Le plus rapide : 1 = jab, 2 = direct, 3 = crochet avant, 4 = crochet arrière, 5 et 6 = uppercuts.' },
];

export interface BoxingConfig {
  /** Boxe, karaté ou kung-fu. */
  discipline: Discipline;
  level: Level;
  rounds: number;
  /** Durée d'un round (s). */
  roundSec: number;
  /** Repos entre deux rounds (s). */
  restSec: number;
  tempo: Tempo;
  /** « jab, direct, crochet », « 1, 2, 3 » ou « coup de poing avant, coup de poing arrière ». */
  style: CallStyle;
  /** Garde, pour dire gauche/droite en termes débutant. */
  stance: Stance;
  /** Ajoute les coups de pied et le genou (kick-boxing, boxe thaï). */
  kicks: boolean;
  /** Ajoute esquives, retraits et parades dans les enchaînements. */
  defense: boolean;
}

export const DEFAULT_BOXING: BoxingConfig = {
  discipline: 'boxe',
  level: 'debutant',
  rounds: 5,
  roundSec: 120,
  restSec: 60,
  tempo: 'normal',
  style: 'noms',
  stance: 'droitier',
  kicks: false,
  defense: true,
};

export const LEVELS: { id: Level; label: string; help: string }[] = [
  { id: 'debutant', label: 'Débutant', help: 'Enchaînements courts (1 à 3 coups) : jab, direct, crochets. Le temps de bien placer chaque coup.' },
  { id: 'intermediaire', label: 'Intermédiaire', help: '2 à 4 coups, uppercuts, coups au corps, esquives et une rafale par round.' },
  { id: 'avance', label: 'Avancé', help: '3 à 6 coups, rythme soutenu, défense et contre, deux rafales par round.' },
];

/** Aide des niveaux en karaté et kung-fu. */
export const LEVELS_MARTIAL_HELP: Record<Level, string> = {
  debutant: 'Techniques de base, une ou deux à la fois : coups de poing, coup de pied de face, blocage et contre.',
  intermediaire: 'Enchaînements de 2 à 3 techniques, coups de pied circulaires et latéraux, coude, genou, une rafale par round.',
  avance: 'Enchaînements de 2 à 4 techniques, rythme soutenu, blocage-contre, deux rafales par round.',
};

export function levelHelp(level: Level, discipline: Discipline = 'boxe'): string {
  return discipline === 'boxe' ? LEVELS.find((l) => l.id === level)!.help : LEVELS_MARTIAL_HELP[level];
}

export const TEMPOS: { id: Tempo; label: string }[] = [
  { id: 'calme', label: 'Technique' },
  { id: 'normal', label: 'Normal' },
  { id: 'intense', label: 'Intense' },
];

/** Coups et mouvements. Les numéros suivent la convention des clubs de boxe (1 = jab … 6 = uppercut arrière). */
export type BoxStrike =
  | 'jab'
  | 'direct'
  | 'crochetAv'
  | 'crochetAr'
  | 'upperAv'
  | 'upperAr'
  | 'jabCorps'
  | 'crochetCorps'
  | 'esquive'
  | 'retrait'
  | 'parade'
  | 'rouler'
  | 'low'
  | 'middle'
  | 'teep'
  | 'genou';

/** Coup de boxe ou technique de karaté / kung-fu (identifiant du wiki). */
export type Strike = BoxStrike | MartialId;

export interface StrikeDef {
  /** Nom prononcé (style « noms »). */
  name: string;
  number: string | null;
  defense?: boolean;
  kick?: boolean;
  /** Nom affiché (style « noms »). */
  short: string;
  /** Termes débutant : ce que fait le coup, sans jargon. */
  plain: string;
  plainShort: string;
  /** Temps d'exécution (s), sinon déduit du type de coup. */
  exec?: number;
}

const BOX_STRIKES: Record<BoxStrike, StrikeDef> = {
  jab: { name: 'jab', number: '1', short: 'Jab', plain: 'coup de poing {av}', plainShort: 'Poing {av}' },
  direct: { name: 'direct', number: '2', short: 'Direct', plain: 'coup de poing {ar}', plainShort: 'Poing {ar}' },
  crochetAv: { name: 'crochet', number: '3', short: 'Crochet av.', plain: 'crochet {av}', plainShort: 'Crochet {av}' },
  crochetAr: { name: 'crochet arrière', number: '4', short: 'Crochet arr.', plain: 'crochet {ar}', plainShort: 'Crochet {ar}' },
  upperAv: { name: 'uppercut', number: '5', short: 'Uppercut av.', plain: 'uppercut {av}', plainShort: 'Uppercut {av}' },
  upperAr: { name: 'uppercut arrière', number: '6', short: 'Uppercut arr.', plain: 'uppercut {ar}', plainShort: 'Uppercut {ar}' },
  jabCorps: { name: 'jab au corps', number: '1 corps', short: 'Jab corps', plain: 'poing {av} au ventre', plainShort: 'Poing {av} ventre' },
  crochetCorps: { name: 'crochet au corps', number: '3 corps', short: 'Crochet corps', plain: 'crochet {av} au ventre', plainShort: 'Crochet {av} ventre' },
  esquive: { name: 'esquive', number: null, defense: true, short: 'Esquive', plain: 'esquive la tête', plainShort: 'Esquive la tête' },
  retrait: { name: 'retrait', number: null, defense: true, short: 'Retrait', plain: 'recule', plainShort: 'Recule' },
  parade: { name: 'parade', number: null, defense: true, short: 'Parade', plain: 'pare avec le gant', plainShort: 'Pare' },
  rouler: { name: 'rouler', number: null, defense: true, short: 'Rouler', plain: 'passe dessous', plainShort: 'Passe dessous' },
  low: { name: 'low kick', number: null, kick: true, short: 'Low kick', plain: 'coup de pied bas', plainShort: 'Pied bas' },
  middle: { name: 'middle', number: null, kick: true, short: 'Middle', plain: 'coup de pied au corps', plainShort: 'Pied au corps' },
  teep: { name: 'teep', number: null, kick: true, short: 'Teep', plain: 'coup de pied de face', plainShort: 'Pied de face' },
  genou: { name: 'genou', number: null, kick: true, short: 'Genou', plain: 'genou {ar}', plainShort: 'Genou {ar}' },
};

export const STRIKES: Record<Strike, StrikeDef> = { ...BOX_STRIKES } as Record<Strike, StrikeDef>;
for (const [id, t] of Object.entries(TECHNIQUES)) {
  STRIKES[id as MartialId] = { name: t.say, number: null, short: t.name, plain: t.plain, plainShort: t.plainShort, kick: t.kick, defense: t.defense, exec: t.exec };
}

/** Explications affichées dans l'écran (aide-mémoire). */
export const GLOSSARY: { strike: BoxStrike; text: string }[] = [
  { strike: 'jab', text: 'Coup droit du bras avant, rapide, poing qui revient aussitôt au menton.' },
  { strike: 'direct', text: 'Coup droit du bras arrière : pivote le pied et la hanche arrière.' },
  { strike: 'crochetAv', text: 'Crochet du bras avant, coude à hauteur du poing, rotation du buste.' },
  { strike: 'crochetAr', text: 'Crochet du bras arrière.' },
  { strike: 'upperAv', text: 'Uppercut du bras avant : fléchis un peu les jambes et remonte.' },
  { strike: 'upperAr', text: 'Uppercut du bras arrière.' },
  { strike: 'esquive', text: 'Petit déplacement de la tête sur le côté, comme pour éviter un jab.' },
  { strike: 'rouler', text: 'Plie les jambes et passe la tête sous un crochet imaginaire (en U).' },
  { strike: 'retrait', text: 'Recule le buste ou fais un pas en arrière, garde haute.' },
  { strike: 'parade', text: 'Pare un coup imaginaire avec le gant, puis riposte.' },
  { strike: 'low', text: 'Coup de pied circulaire bas (cuisse), jambe arrière.' },
  { strike: 'middle', text: 'Coup de pied circulaire au corps, jambe arrière.' },
  { strike: 'teep', text: 'Coup de pied de face, poussé, jambe avant.' },
  { strike: 'genou', text: 'Genou arrière, en ramenant les mains vers toi.' },
];

/* ------------------------------ Enchaînements ------------------------------ */

type Combo = Strike[];

/** Enchaînements classiques, par niveau minimal. */
const BASE_COMBOS: { combo: BoxStrike[]; level: Level; theme: Theme[] }[] = [
  { combo: ['jab'], level: 'debutant', theme: ['droits'] },
  { combo: ['jab', 'jab'], level: 'debutant', theme: ['droits'] },
  { combo: ['jab', 'direct'], level: 'debutant', theme: ['droits'] },
  { combo: ['direct'], level: 'debutant', theme: ['droits'] },
  { combo: ['jab', 'jab', 'direct'], level: 'debutant', theme: ['droits'] },
  { combo: ['jab', 'direct', 'crochetAv'], level: 'debutant', theme: ['crochets'] },
  { combo: ['jab', 'crochetAv'], level: 'debutant', theme: ['crochets'] },
  { combo: ['crochetAv', 'direct'], level: 'debutant', theme: ['crochets'] },
  { combo: ['direct', 'crochetAv'], level: 'debutant', theme: ['crochets'] },
  { combo: ['crochetAv', 'crochetAr'], level: 'debutant', theme: ['crochets'] },
  { combo: ['jab', 'direct', 'crochetAv', 'direct'], level: 'intermediaire', theme: ['crochets'] },
  { combo: ['jab', 'direct', 'crochetAv', 'crochetAr'], level: 'intermediaire', theme: ['crochets'] },
  { combo: ['jab', 'upperAr'], level: 'intermediaire', theme: ['uppercuts'] },
  { combo: ['jab', 'direct', 'upperAv'], level: 'intermediaire', theme: ['uppercuts'] },
  { combo: ['upperAv', 'crochetAv'], level: 'intermediaire', theme: ['uppercuts'] },
  { combo: ['upperAr', 'crochetAv', 'direct'], level: 'intermediaire', theme: ['uppercuts'] },
  { combo: ['jab', 'direct', 'upperAv', 'direct'], level: 'intermediaire', theme: ['uppercuts'] },
  { combo: ['jabCorps', 'jab'], level: 'intermediaire', theme: ['corps'] },
  { combo: ['jab', 'direct', 'crochetCorps'], level: 'intermediaire', theme: ['corps'] },
  { combo: ['crochetCorps', 'crochetAv'], level: 'intermediaire', theme: ['corps'] },
  { combo: ['jab', 'jabCorps', 'direct'], level: 'intermediaire', theme: ['corps'] },
  { combo: ['esquive', 'direct', 'crochetAv'], level: 'intermediaire', theme: ['defense'] },
  { combo: ['jab', 'direct', 'rouler', 'crochetAr'], level: 'intermediaire', theme: ['defense'] },
  { combo: ['parade', 'direct'], level: 'intermediaire', theme: ['defense'] },
  { combo: ['retrait', 'direct', 'crochetAv'], level: 'intermediaire', theme: ['defense'] },
  { combo: ['jab', 'direct', 'crochetAv', 'direct', 'crochetAv'], level: 'avance', theme: ['crochets'] },
  { combo: ['jab', 'direct', 'upperAv', 'crochetAr', 'direct'], level: 'avance', theme: ['uppercuts'] },
  { combo: ['jab', 'jab', 'direct', 'crochetCorps', 'crochetAv', 'direct'], level: 'avance', theme: ['corps'] },
  { combo: ['upperAr', 'upperAv', 'crochetAr', 'crochetAv'], level: 'avance', theme: ['uppercuts'] },
  { combo: ['jab', 'direct', 'rouler', 'crochetAr', 'crochetAv', 'direct'], level: 'avance', theme: ['defense'] },
  { combo: ['esquive', 'upperAr', 'crochetAv', 'direct'], level: 'avance', theme: ['defense'] },
  { combo: ['crochetAv', 'crochetCorps', 'crochetAv', 'direct'], level: 'avance', theme: ['corps'] },
];

const KICK_COMBOS: { combo: BoxStrike[]; level: Level }[] = [
  { combo: ['jab', 'direct', 'low'], level: 'debutant' },
  { combo: ['teep'], level: 'debutant' },
  { combo: ['jab', 'middle'], level: 'debutant' },
  { combo: ['jab', 'direct', 'crochetAv', 'low'], level: 'intermediaire' },
  { combo: ['teep', 'direct', 'crochetAv'], level: 'intermediaire' },
  { combo: ['jab', 'genou'], level: 'intermediaire' },
  { combo: ['direct', 'crochetAv', 'middle'], level: 'intermediaire' },
  { combo: ['jab', 'direct', 'upperAv', 'genou', 'middle'], level: 'avance' },
  { combo: ['teep', 'jab', 'direct', 'crochetAv', 'low'], level: 'avance' },
];

export type Theme = 'droits' | 'crochets' | 'uppercuts' | 'corps' | 'defense' | 'libre' | 'poings' | 'pieds' | 'blocages';

export const THEMES: Record<Theme, string> = {
  droits: 'jab et direct',
  crochets: 'crochets',
  uppercuts: 'uppercuts',
  corps: 'coups au corps',
  defense: 'défense et contre',
  libre: 'tout mélangé',
  poings: 'poings et mains',
  pieds: 'coups de pied',
  blocages: 'blocage et contre',
};

/** Thèmes des rounds en karaté (noms japonais) et en kung-fu. */
const THEMES_MARTIAL: Record<MartialDiscipline, Partial<Record<Theme, string>>> = {
  karate: { poings: 'tsuki et uchi, les coups de poing', pieds: 'geri, les coups de pied', blocages: 'uke, blocage et contre' },
  kungfu: { poings: 'poings et paumes', pieds: 'coups de pied', blocages: 'parade et contre' },
};

/** Thèmes reformulés sans jargon (style « termes débutant »). */
export const THEMES_SIMPLE: Record<Theme, string> = {
  droits: 'coups de poing en ligne droite',
  crochets: 'coups de poing circulaires',
  uppercuts: 'coups de poing remontants',
  corps: 'coups au ventre',
  defense: 'défense et contre',
  libre: 'tout mélangé',
  poings: 'coups de poing et de main',
  pieds: 'coups de pied',
  blocages: 'blocage et contre',
};

export function themeLabel(theme: Theme, style: CallStyle, discipline: Discipline = 'boxe'): string {
  if (discipline !== 'boxe' && style !== 'simple') return THEMES_MARTIAL[discipline][theme] ?? THEMES[theme];
  return (style === 'simple' ? THEMES_SIMPLE : THEMES)[theme];
}

/** Thèmes des rounds successifs selon le niveau ; le dernier round est toujours « libre ». */
const THEME_ORDER: Record<Level, Theme[]> = {
  debutant: ['droits', 'crochets', 'droits', 'crochets', 'libre'],
  intermediaire: ['droits', 'crochets', 'uppercuts', 'corps', 'defense', 'libre'],
  avance: ['crochets', 'uppercuts', 'corps', 'defense', 'libre'],
};

const THEME_ORDER_MARTIAL: Record<Level, Theme[]> = {
  debutant: ['poings', 'pieds', 'poings', 'blocages', 'pieds', 'libre'],
  intermediaire: ['poings', 'pieds', 'blocages', 'libre'],
  avance: ['pieds', 'blocages', 'poings', 'libre'],
};

const LEVEL_RANK: Record<Level, number> = { debutant: 0, intermediaire: 1, avance: 2 };

export function roundTheme(c: BoxingConfig, round: number): Theme {
  if (round === c.rounds && c.rounds > 1) return 'libre';
  const martial = c.discipline !== 'boxe';
  const order = (martial ? THEME_ORDER_MARTIAL : THEME_ORDER)[c.level].filter((t) => c.defense || (t !== 'defense' && t !== 'blocages'));
  return order[(round - 1) % order.length];
}

/** Enchaînements possibles pour un round (thème + niveau + options). */
export function comboPool(c: BoxingConfig, theme: Theme): Combo[] {
  const rank = LEVEL_RANK[c.level];
  const ok = (combo: Combo) => c.defense || !combo.some((s) => STRIKES[s].defense);
  if (c.discipline !== 'boxe') {
    // Karaté, kung-fu : les coups de pied font partie de la discipline (l'option « coups de pied » ne s'applique pas).
    const base = MARTIAL_COMBOS[c.discipline].filter((b) => LEVEL_RANK[b.level] <= rank && ok(b.combo));
    const themed = theme === 'libre' ? base : base.filter((b) => b.theme.includes(theme as never));
    const easy = base.filter((b) => b.level === 'debutant' && b.combo.length <= 2);
    let pool: Combo[] = [...themed, ...themed, ...easy].map((b) => b.combo);
    if (c.level === 'avance') pool = pool.filter((p) => p.length >= 2);
    return pool.length ? pool : [MARTIAL_COMBOS[c.discipline][0].combo];
  }
  const base = BASE_COMBOS.filter((b) => LEVEL_RANK[b.level] <= rank && ok(b.combo));
  // Le thème du round domine, mais on garde quelques enchaînements simples pour respirer.
  const themed = theme === 'libre' ? base : base.filter((b) => b.theme.includes(theme));
  const easy = base.filter((b) => b.level === 'debutant' && b.combo.length <= 2);
  let pool = [...themed, ...themed, ...easy].map((b) => b.combo);
  // Au niveau avancé, on écarte les coups isolés.
  if (c.level === 'avance') pool = pool.filter((p) => p.length >= 2);
  if (c.kicks) {
    const kicks = KICK_COMBOS.filter((k) => LEVEL_RANK[k.level] <= rank).map((k) => k.combo);
    pool = [...pool, ...kicks, ...(theme === 'libre' ? kicks : [])];
  }
  return pool.length ? pool : [['jab', 'direct']];
}

/** Nom d'un coup selon le style choisi, à dire (speech) ou à afficher (display). */
export function strikeLabel(s: Strike, style: CallStyle, use: 'speech' | 'display', stance: Stance = 'droitier'): string {
  const d = STRIKES[s];
  if (style === 'numeros' && d.number) return d.number;
  if (style === 'simple') {
    const { av, ar } = sides(stance);
    return (use === 'speech' ? d.plain : d.plainShort).replace('{av}', av).replace('{ar}', ar);
  }
  return use === 'speech' ? d.name : d.short;
}

/** Texte annoncé pour un enchaînement. */
export function comboSpeech(combo: Combo, style: CallStyle, stance: Stance = 'droitier'): string {
  return combo
    .map((s) => {
      return strikeLabel(s, style, 'speech', stance);
    })
    .join(', ');
}

/* --------------------------------- Séance --------------------------------- */

export type CallKind = 'round' | 'combo' | 'burst' | 'burstEnd' | 'tip' | 'last10' | 'rest' | 'restSoon' | 'countdown' | 'end';

export interface Call {
  /** Secondes depuis le début de la séance. */
  t: number;
  kind: CallKind;
  /** Ce qui est dit. */
  say: string;
  /** Enchaînement affiché (consignes de frappe). */
  combo?: Combo;
  /** Durée pendant laquelle l'affichage reste pertinent (rafale). */
  hold?: number;
}

export interface Segment {
  kind: 'prep' | 'round' | 'rest';
  start: number;
  seconds: number;
  /** 1…n (0 pour la préparation). */
  round: number;
  theme?: Theme;
}

export interface BoxingPlan {
  segments: Segment[];
  calls: Call[];
  total: number;
}

export const PREP_SEC = 10;

/** Repos minimal entre deux consignes, en plus du temps d'annonce et d'exécution (s). */
const RECOVERY: Record<Level, number> = { debutant: 2.6, intermediaire: 1.7, avance: 1.1 };
const TEMPO_K: Record<Tempo, number> = { calme: 1.45, normal: 1, intense: 0.7 };

/** Durée approximative d'une annonce (voix française, débit légèrement accéléré). */
export function speakSeconds(text: string): number {
  const syll = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .reduce((n, w) => n + Math.max(1, (w.match(/[aeiouy]+/g) ?? []).length), 0);
  return 0.3 + syll * 0.17;
}

/** Temps entre le début d'une annonce et la suivante. */
export function comboGap(combo: Combo, c: BoxingConfig): number {
  const exec = combo.reduce((t, s) => t + (STRIKES[s].exec ?? (STRIKES[s].kick ? 0.9 : STRIKES[s].defense ? 0.6 : isMartialId(s) ? 0.5 : 0.4)), 0);
  return speakSeconds(comboSpeech(combo, c.style, c.stance)) + exec + RECOVERY[c.level] * TEMPO_K[c.tempo];
}

const TIPS = [
  'Les mains reviennent au visage',
  'Menton rentré',
  'Expire sur chaque coup',
  'Bouge les appuis',
  'Tourne les hanches',
  'Reste relâché, frappe vite',
  'Tourne autour du sac',
  'Garde les coudes serrés',
];

const BURSTS_SIMPLE = ['Gauche, droite, sans t’arrêter', 'Crochets enchaînés', 'Uppercuts enchaînés', 'Coups de poing en ligne droite enchaînés'];

const BURSTS = ['Directs enchaînés', 'Crochets enchaînés', 'Uppercuts enchaînés', 'Un deux, un deux, sans t’arrêter'];

const MARTIAL_TEXT: Record<MartialDiscipline, { tips: string[]; bursts: string[]; burstsSimple: string[]; fight: string; prep: string }> = {
  karate: {
    tips: ['Ramène le poing à la hanche, hikite', 'La force part des hanches', 'Talon arrière au sol', 'Kiai sur la dernière technique', 'Replie la jambe après chaque coup de pied', 'Expire sur chaque technique', 'Regard sur la cible'],
    bursts: ['Guiakou zouki enchaînés', 'Kizami, guiakou, sans t’arrêter', 'Maé guéri alternés'],
    burstsSimple: ['Coups de poing gauche, droite, sans t’arrêter', 'Coups de pied de face alternés'],
    fight: 'Hajimé !',
    prep: 'Place-toi face au sac, en garde de combat.',
  },
  kungfu: {
    tips: ['Enracine-toi dans tes appuis', 'Le coup part des pieds et passe par la taille', 'Reste relâché jusqu’à l’impact', 'Coudes bas, protège le centre', 'Épaules basses', 'Expire sur chaque technique'],
    bursts: ['Poings en chaîne', 'Tchong tchuène gauche, droite', 'Tane touï alternés'],
    burstsSimple: ['Poings en chaîne', 'Coups de poing gauche, droite, sans t’arrêter', 'Coups de pied fouettés alternés'],
    fight: 'Allez !',
    prep: 'Place-toi face au sac, en garde.',
  },
};

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const numberWord = (n: number) => ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'][n] ?? String(n);

function durationWords(sec: number): string {
  if (sec % 60 === 0) return sec === 60 ? 'une minute' : `${numberWord(sec / 60)} minutes`;
  if (sec > 60) return `${Math.floor(sec / 60)} minute ${sec % 60}`;
  return `${sec} secondes`;
}

/**
 * Construit la séance : préparation, rounds (thème, consignes, rafales, conseils, 10 dernières
 * secondes à fond), repos (annonce du round suivant, 3-2-1).
 */
export function buildPlan(c: BoxingConfig, seed = 1): BoxingPlan {
  const rand = rng(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  const segments: Segment[] = [];
  const calls: Call[] = [];
  let t = 0;
  segments.push({ kind: 'prep', start: 0, seconds: PREP_SEC, round: 0 });
  const martial = c.discipline !== 'boxe' ? MARTIAL_TEXT[c.discipline] : null;
  const tips = martial?.tips ?? TIPS;
  const fight = martial?.fight ?? 'Boxe !';
  const label = (th: Theme) => themeLabel(th, c.style, c.discipline);
  calls.push({ t: 0, kind: 'tip', say: martial?.prep ?? 'Mets tes gants et place-toi face au sac, en garde.' });
  for (const n of [3, 2, 1]) calls.push({ t: PREP_SEC - n, kind: 'countdown', say: String(n) });
  t = PREP_SEC;

  for (let r = 1; r <= c.rounds; r++) {
    const theme = roundTheme(c, r);
    const start = t;
    const end = start + c.roundSec;
    segments.push({ kind: 'round', start, seconds: c.roundSec, round: r, theme });
    const roundSay = r === c.rounds && c.rounds > 1 ? `Dernier round ! ${label(theme)}. ${fight}` : `Round ${r}, ${label(theme)}. ${fight}`;
    calls.push({ t: start, kind: 'round', say: roundSay });

    // Rafales : moments à fond, placés dans le corps du round.
    const nBursts = c.roundSec < 60 ? 0 : c.level === 'debutant' ? 0 : c.level === 'intermediaire' ? 1 : 2;
    const burstLen = c.level === 'avance' ? 15 : 10;
    const bursts: number[] = [];
    for (let b = 0; b < nBursts; b++) {
      const lo = start + 15 + ((c.roundSec - 40) * b) / nBursts;
      const hi = start + 15 + ((c.roundSec - 40) * (b + 1)) / nBursts - burstLen;
      bursts.push(Math.round(lo + rand() * Math.max(0, hi - lo)));
    }

    const pool = comboPool(c, theme);
    const last10 = c.roundSec >= 30 ? end - 10 : end;
    let at = start + Math.max(2.5, speakSeconds(roundSay) + 0.2);
    let sinceTip = 0;
    let prev: Combo | null = null;
    while (true) {
      const burst = bursts.find((b) => at >= b - 0.5 && at < b + burstLen);
      if (burst !== undefined) {
        const what = pick(martial ? (c.style === 'simple' ? martial.burstsSimple : martial.bursts) : c.style === 'simple' ? BURSTS_SIMPLE : BURSTS);
        calls.push({ t: burst, kind: 'burst', say: `Rafale ! ${what}, à fond !`, hold: burstLen });
        calls.push({ t: burst + burstLen, kind: 'burstEnd', say: 'Et on souffle, garde haute.' });
        bursts.splice(bursts.indexOf(burst), 1);
        at = burst + burstLen + 3;
        continue;
      }
      // Pas d'enchaînement qui empiète sur une rafale ou sur les 10 dernières secondes.
      let combo = pick(pool);
      if (prev && combo.join() === prev.join()) combo = pick(pool);
      const gap = comboGap(combo, c);
      const nextBurst = Math.min(...bursts, Infinity);
      if (at + gap > last10 + 0.5 || at + speakSeconds(comboSpeech(combo, c.style, c.stance)) > nextBurst - 0.5) {
        if (nextBurst < last10) {
          at = nextBurst;
          continue;
        }
        break;
      }
      calls.push({ t: round1(at), kind: 'combo', say: comboSpeech(combo, c.style, c.stance), combo });
      prev = combo;
      at += gap;
      sinceTip += 1;
      // Un conseil de temps en temps, à la place d'une consigne.
      if (sinceTip >= 6 && rand() < 0.35 && at + 4 < Math.min(last10, ...bursts)) {
        calls.push({ t: round1(at), kind: 'tip', say: pick(tips) });
        at += 3.5;
        sinceTip = 0;
      }
    }
    if (last10 < end) calls.push({ t: last10, kind: 'last10', say: 'Dix secondes ! À fond jusqu’au bout !', hold: 10 });

    t = end;
    if (r < c.rounds && c.restSec > 0) {
      segments.push({ kind: 'rest', start: t, seconds: c.restSec, round: r });
      calls.push({ t, kind: 'rest', say: `Repos, ${durationWords(c.restSec)}. Respire, secoue les bras.` });
      const next = roundTheme(c, r + 1);
      if (c.restSec >= 20) {
        calls.push({
          t: t + c.restSec - 10,
          kind: 'restSoon',
          say: r + 1 === c.rounds ? `Dernier round dans dix secondes, ${label(next)}. En garde.` : `Round ${r + 1} dans dix secondes, ${label(next)}. En garde.`,
        });
      }
      for (const n of [3, 2, 1]) if (c.restSec > 5) calls.push({ t: t + c.restSec - n, kind: 'countdown', say: String(n) });
      t += c.restSec;
    }
  }
  calls.push({ t, kind: 'end', say: 'Terminé, bravo ! Belle séance.' });
  calls.sort((a, b) => a.t - b.t);
  return { segments, calls, total: t };
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** Segment en cours à `elapsed` secondes (null = séance terminée). */
export function segmentAt(plan: BoxingPlan, elapsed: number): { index: number; remaining: number } | null {
  for (let i = 0; i < plan.segments.length; i++) {
    const s = plan.segments[i];
    if (elapsed < s.start + s.seconds) return { index: i, remaining: s.start + s.seconds - elapsed };
  }
  return null;
}

/** Dernière consigne de frappe (enchaînement ou rafale) affichée à `elapsed`. */
export function currentCall(plan: BoxingPlan, elapsed: number): Call | null {
  let found: Call | null = null;
  for (const c of plan.calls) {
    if (c.t > elapsed) break;
    if (c.kind === 'combo' || c.kind === 'burst' || c.kind === 'last10') found = c;
    if (c.kind === 'burstEnd' || c.kind === 'rest' || c.kind === 'round') found = null;
  }
  return found;
}

/** Nombre de coups demandés pendant la séance (rafales et 10 dernières secondes exclues). */
export function plannedStrikes(plan: BoxingPlan): number {
  return plan.calls.reduce((n, c) => n + (c.combo ? c.combo.filter((s) => !STRIKES[s].defense).length : 0), 0);
}

/** Titre de séance : « Sac de frappe 5 × 2 min », « Karaté au sac 5 × 2 min ». */
export function boxingTitle(c: BoxingConfig): string {
  const d = c.roundSec % 60 === 0 ? `${c.roundSec / 60} min` : `${c.roundSec} s`;
  const what = c.discipline === 'karate' ? 'Karaté au sac' : c.discipline === 'kungfu' ? 'Kung-fu au sac' : 'Sac de frappe';
  return `${what} ${c.rounds} × ${d}`;
}
