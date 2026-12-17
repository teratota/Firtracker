import {
  DESOPHRONISATION,
  LIEU_RESSOURCE,
  PILATES_CORE,
  PILATES_DOS,
  PREPA_MENTALE,
  SOPHRO_DYNAMIC,
  SOPHRO_STRESS,
  SOPHRONISATION,
  YOGA_MATIN,
  YOGA_RECUP,
} from './routines';
import type { Pose, SophroExercise } from './routines';
import { AUDIO_INDEX } from './audioIndex';

/**
 * Mode détente : méditation guidée (programmes (cohérence cardiaque, respiration carrée, 4-7-8, scan corporel,
 * pleine conscience, endormissement, récupération), sophrologie, yoga et Pilates, transformés en une chronologie de blocs et
 * d'annonces vocales. Sans dépendance (testé par scripts/test-meditation.ts).
 */

export type ProgramId =
  | 'coherence'
  | 'carre'
  | '478'
  | 'scan'
  | 'pleine'
  | 'sommeil'
  | 'recup'
  | 'sophro-relax'
  | 'sophro-dyn'
  | 'sophro-stress'
  | 'sophro-prepa'
  | 'yoga-matin'
  | 'yoga-recup'
  | 'pilates-core'
  | 'pilates-dos';

export type Category = 'meditation' | 'sophro' | 'yoga' | 'pilates';

export const CATEGORIES: { id: Category; label: string; emoji: string }[] = [
  { id: 'meditation', label: 'Méditation', emoji: '🧘' },
  { id: 'sophro', label: 'Sophrologie', emoji: '🌿' },
  { id: 'yoga', label: 'Yoga', emoji: '🕉️' },
  { id: 'pilates', label: 'Pilates', emoji: '🤸' },
];

/** Durées des phases d'un cycle respiratoire, en secondes (0 = pas de rétention). */
export interface BreathPattern {
  inhale: number;
  hold: number;
  exhale: number;
  holdOut: number;
}

export type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'holdOut';

export interface Program {
  id: ProgramId;
  category: Category;
  emoji: string;
  title: string;
  sub: string;
  help: string;
  /** Respiration rythmée de référence (animation du cercle). */
  pattern: BreathPattern;
  durations: number[];
  defaultMinutes: number;
}

export interface Block {
  kind: 'talk' | 'breath' | 'free' | 'exercise' | 'pose';
  /** Nom de la posture ou de l'exercice (yoga, Pilates, sophrologie). */
  title?: string;
  /** Nom d'origine (sanskrit) ou côté travaillé. */
  sub?: string;
  start: number;
  seconds: number;
  /** Rythme suivi par le cercle pendant ce bloc (sinon respiration libre, lente). */
  pattern?: BreathPattern;
  /** Texte affiché à l'écran pendant le bloc. */
  caption: string;
}

export interface Cue {
  t: number;
  say: string;
  /** 'guide' = consigne, 'breath' = « inspire / expire », 'bell' = début/fin. */
  kind: 'guide' | 'breath' | 'bell';
}

export interface MeditationPlan {
  program: ProgramId;
  total: number;
  blocks: Block[];
  cues: Cue[];
}

const COHERENCE: BreathPattern = { inhale: 5, hold: 0, exhale: 5, holdOut: 0 };
const CARRE: BreathPattern = { inhale: 4, hold: 4, exhale: 4, holdOut: 4 };
const P478: BreathPattern = { inhale: 4, hold: 7, exhale: 8, holdOut: 0 };
const RECUP: BreathPattern = { inhale: 4, hold: 0, exhale: 6, holdOut: 0 };
/** Respiration naturelle (cercle qui « respire » doucement pendant les consignes). */
export const CALM: BreathPattern = { inhale: 4, hold: 0, exhale: 6, holdOut: 0 };

export const PROGRAMS: Program[] = [
  {
    id: 'coherence',
    category: 'meditation',
    emoji: '💓',
    title: 'Cohérence cardiaque',
    sub: '5 s / 5 s, anti-stress',
    help: 'Six respirations par minute : inspire 5 s, expire 5 s. Idéal trois fois par jour, 5 minutes.',
    pattern: COHERENCE,
    durations: [3, 5, 10],
    defaultMinutes: 5,
  },
  {
    id: 'carre',
    category: 'meditation',
    emoji: '🟦',
    title: 'Respiration carrée',
    sub: '4-4-4-4, concentration',
    help: 'Inspire, bloque, expire, bloque : 4 s chacun. Recentre avant une séance ou un effort.',
    pattern: CARRE,
    durations: [3, 5, 10],
    defaultMinutes: 5,
  },
  {
    id: '478',
    category: 'meditation',
    emoji: '🌙',
    title: 'Respiration 4-7-8',
    sub: 'Calme profond',
    help: 'Inspire 4 s par le nez, retiens 7 s, expire 8 s par la bouche. Apaise vite le système nerveux.',
    pattern: P478,
    durations: [3, 5, 10],
    defaultMinutes: 3,
  },
  {
    id: 'scan',
    category: 'meditation',
    emoji: '🧍',
    title: 'Scan corporel',
    sub: 'Détente de la tête aux pieds',
    help: 'Ton attention parcourt le corps zone par zone pour relâcher les tensions.',
    pattern: CALM,
    durations: [5, 10, 15, 20],
    defaultMinutes: 10,
  },
  {
    id: 'pleine',
    category: 'meditation',
    emoji: '🍃',
    title: 'Pleine conscience',
    sub: 'Attention au souffle',
    help: 'Tu observes ta respiration, tes pensées et les sons, sans juger. Des rappels doux te ramènent au souffle.',
    pattern: CALM,
    durations: [5, 10, 15, 20],
    defaultMinutes: 10,
  },
  {
    id: 'sommeil',
    category: 'meditation',
    emoji: '😴',
    title: 'Endormissement',
    sub: 'À écouter au lit',
    help: 'Respiration 4-7-8 puis relâchement progressif. La voix baisse et la séance se termine sans cloche.',
    pattern: P478,
    durations: [10, 15, 20],
    defaultMinutes: 15,
  },
  {
    id: 'recup',
    category: 'meditation',
    emoji: '🔋',
    title: 'Récupération',
    sub: 'Après la séance',
    help: 'Expiration plus longue que l’inspiration pour faire redescendre le cœur, puis relâchement des muscles travaillés.',
    pattern: RECUP,
    durations: [3, 5, 10],
    defaultMinutes: 5,
  },
  {
    id: 'sophro-relax',
    category: 'sophro',
    emoji: '🏝️',
    title: 'Relaxation et lieu ressource',
    sub: 'Sophronisation, visualisation',
    help: 'Détente du corps zone par zone, puis visualisation d’un lieu où tu te sens bien, pour retrouver le calme quand tu veux.',
    pattern: CALM,
    durations: [10, 15, 20],
    defaultMinutes: 10,
  },
  {
    id: 'sophro-dyn',
    category: 'sophro',
    emoji: '🌬️',
    title: 'Relaxation dynamique',
    sub: 'Debout, mouvements et souffle',
    help: 'Exercices debout de sophrologie : pompage des épaules, hérisson, moulin. Tu inspires, tu bouges en retenant l’air, tu relâches et tu accueilles les sensations.',
    pattern: CALM,
    durations: [5, 10],
    defaultMinutes: 10,
  },
  {
    id: 'sophro-stress',
    category: 'sophro',
    emoji: '🌊',
    title: 'Anti-stress express',
    sub: 'Évacuer les tensions',
    help: 'Le sac de sable et le soufflet : tu rassembles tes tensions puis tu les relâches avec le souffle. Parfait en cas de coup de stress.',
    pattern: CALM,
    durations: [3, 5],
    defaultMinutes: 5,
  },
  {
    id: 'sophro-prepa',
    category: 'sophro',
    emoji: '🎯',
    title: 'Préparation mentale',
    sub: 'Avant une séance ou un défi',
    help: 'Respiration de recentrage puis visualisation positive de ta séance, et un geste d’ancrage pour retrouver ta confiance.',
    pattern: CALM,
    durations: [5, 10],
    defaultMinutes: 5,
  },
  {
    id: 'yoga-matin',
    category: 'yoga',
    emoji: '🌅',
    title: 'Yoga du matin',
    sub: 'Éveil, guerriers, équilibre',
    help: 'Enchaînement doux pour réveiller le corps : montagne, flexion, chien tête en bas, cobra, guerriers et arbre, puis relaxation.',
    pattern: CALM,
    durations: [10, 15, 20, 30],
    defaultMinutes: 15,
  },
  {
    id: 'yoga-recup',
    category: 'yoga',
    emoji: '🧎',
    title: 'Yoga récupération',
    sub: 'Hanches, dos, ischios',
    help: 'Postures tenues pour étirer après l’entraînement : enfant, chat-vache, fente, pigeon, pince, torsion, jambes au mur.',
    pattern: CALM,
    durations: [10, 15, 20, 30],
    defaultMinutes: 15,
  },
  {
    id: 'pilates-core',
    category: 'pilates',
    emoji: '🎽',
    title: 'Pilates sangle abdominale',
    sub: 'Hundred, roll up, planche',
    help: 'Les classiques du Pilates au sol pour le centre du corps. Mouvements lents et contrôlés, souffle coordonné.',
    pattern: CALM,
    durations: [10, 15, 20],
    defaultMinutes: 15,
  },
  {
    id: 'pilates-dos',
    category: 'pilates',
    emoji: '🦴',
    title: 'Pilates dos et posture',
    sub: 'Mobilité de la colonne',
    help: 'Pont articulé, spine stretch, scie, cygne : mobiliser et renforcer le dos en douceur.',
    pattern: CALM,
    durations: [10, 15, 20],
    defaultMinutes: 15,
  },
];

export function programById(id: ProgramId): Program {
  return PROGRAMS.find((p) => p.id === id) ?? PROGRAMS[0];
}

/** Durée d'une phrase : celle de la piste enregistrée si elle existe, sinon une estimation (voix du téléphone). */
export function speakSeconds(text: string): number {
  return AUDIO_INDEX[text]?.seconds ?? estimateSeconds(text);
}

/** Durée estimée d'une phrase lue posément par la synthèse vocale (débit ralenti). */
export function estimateSeconds(text: string): number {
  const syll = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .reduce((n, w) => n + Math.max(1, (w.match(/[aeiouy]+/g) ?? []).length), 0);
  return 0.5 + syll * 0.22;
}

export function cycleSeconds(p: BreathPattern): number {
  return p.inhale + p.hold + p.exhale + p.holdOut;
}

export const PHASE_LABEL: Record<BreathPhase, string> = {
  inhale: 'Inspire',
  hold: 'Retiens',
  exhale: 'Expire',
  holdOut: 'Poumons vides',
};

/**
 * Où en est la respiration à l'instant t (secondes depuis le début du cycle) :
 * phase, secondes restantes dans la phase et taille du cercle (0 = poumons vides, 1 = pleins).
 */
export function breathAt(p: BreathPattern, t: number): { phase: BreathPhase; remaining: number; fill: number } {
  const c = cycleSeconds(p);
  let x = ((t % c) + c) % c;
  const ease = (k: number) => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, k))) / 2;
  if (x < p.inhale) return { phase: 'inhale', remaining: p.inhale - x, fill: ease(x / p.inhale) };
  x -= p.inhale;
  if (x < p.hold) return { phase: 'hold', remaining: p.hold - x, fill: 1 };
  x -= p.hold;
  if (x < p.exhale) return { phase: 'exhale', remaining: p.exhale - x, fill: 1 - ease(x / p.exhale) };
  x -= p.exhale;
  return { phase: 'holdOut', remaining: p.holdOut - x, fill: 0 };
}

/* ------------------------------ Textes ------------------------------ */

const INTRO = [
  'Installe-toi confortablement, assis ou allongé.',
  'Laisse tes épaules descendre, relâche la mâchoire.',
  'Tu peux fermer les yeux, ou poser ton regard sur le cercle.',
];

const OUTRO = [
  'Laisse ta respiration redevenir naturelle.',
  'Prends conscience de ton corps, des appuis, des sons autour de toi.',
  'Bouge doucement les doigts, puis ouvre les yeux quand tu es prêt.',
];

const BODY_PARTS = [
  'Porte ton attention sur le sommet de ta tête, puis ton front. Laisse-le se lisser.',
  'Relâche les yeux, les joues, la mâchoire. Laisse la langue se détendre.',
  'Descends vers la nuque et les épaules. À chaque expiration, elles s’alourdissent.',
  'Sens tes bras, tes coudes, tes avant-bras, jusqu’au bout des doigts.',
  'Observe ta poitrine qui monte et descend, sans rien changer.',
  'Le ventre se gonfle et se relâche. Laisse-le complètement souple.',
  'Porte ton attention sur le bas du dos. Laisse-le s’enfoncer dans le support.',
  'Les hanches, le bassin, les fessiers se relâchent.',
  'Sens tes cuisses, lourdes et détendues.',
  'Les genoux, les mollets, les chevilles se détendent.',
  'Enfin les pieds, jusqu’au bout des orteils.',
  'Ressens maintenant ton corps tout entier, calme et détendu.',
];

const MINDFUL_REMINDERS = [
  'Observe simplement l’air qui entre et qui sort.',
  'Si une pensée arrive, remarque-la, puis reviens doucement au souffle.',
  'Sens l’air plus frais à l’inspiration, plus chaud à l’expiration.',
  'Écoute les sons autour de toi, sans les juger, puis reviens au souffle.',
  'Il n’y a rien à réussir. Juste être là, maintenant.',
  'Remarque les sensations du corps : le poids, la chaleur, les appuis.',
  'Chaque fois que l’esprit s’égare et que tu le ramènes, c’est l’exercice lui-même.',
  'Compte tes respirations de un à dix, puis recommence.',
  'Laisse les pensées passer comme des nuages dans le ciel.',
  'Relâche le visage, le front, la mâchoire. Puis reviens au souffle.',
  'Accueille ce qui est là, une émotion, une tension, sans chercher à la changer.',
  'Sens le léger temps de repos à la fin de chaque expiration.',
];

const RECUP_PARTS = [
  'Relâche les jambes, les cuisses et les mollets qui ont travaillé.',
  'Détends le dos et les épaules. Laisse partir la tension de l’effort.',
  'Relâche les bras et les mains, paumes ouvertes.',
  'Sens ton cœur ralentir à chaque expiration.',
  'Pense à ce que tu viens d’accomplir. Ton corps se reconstruit maintenant.',
];

function patternIntro(p: BreathPattern): string {
  if (p === COHERENCE) return 'Nous allons respirer à six cycles par minute. Inspire cinq secondes, expire cinq secondes. Suis le cercle.';
  if (p === CARRE) return 'Respiration carrée : inspire quatre secondes, retiens quatre, expire quatre, poumons vides quatre. Suis le cercle.';
  if (p === P478) return 'Inspire par le nez sur quatre temps, retiens sept temps, puis expire lentement par la bouche sur huit temps.';
  return 'Inspire par le nez sur quatre temps, puis expire lentement sur six temps, plus long que l’inspiration.';
}

/* ------------------------------ Construction ------------------------------ */

const LEAD = 3; // silence avant la première consigne
const GAP = 1.2; // pause entre deux phrases d'un bloc parlé
/** Silence maximal entre deux consignes (s) : au-delà, on a l'impression que la voix s'est arrêtée. */
export const MAX_GAP = 15;
/** Endormissement : la voix se fait plus rare, mais ne disparaît pas. */
export const MAX_GAP_SLEEP = 30;

export type RelancePool = 'calm' | 'sophro' | 'pose' | 'sleep';

/** Petites relances pour ne jamais laisser de long silence. */
const RELANCES: Record<RelancePool, string[]> = {
  calm: [
    'Respire calmement.',
    'Laisse ton corps se détendre un peu plus à chaque expiration.',
    'Si ton esprit s’égare, ramène-le doucement au souffle.',
    'Sens l’air entrer, puis sortir.',
    'Relâche les épaules et le visage.',
    'Tout va bien. Tu es là, tranquille.',
  ],
  sophro: [
    'Accueille les sensations, sans les juger.',
    'Observe ce qui se passe dans ton corps : chaleur, picotements, légèreté.',
    'Laisse la détente s’installer et se diffuser.',
    'Respire tranquillement par le nez.',
    'Profite de ce calme qui grandit en toi.',
  ],
  pose: [
    'Respire calmement par le nez.',
    'Garde la posture, sans forcer.',
    'Relâche les épaules et le visage.',
    'À chaque expiration, détends-toi un peu plus dans la posture.',
    'Reste concentré sur ton souffle.',
  ],
  sleep: [
    'Tout ton corps est lourd et détendu.',
    'Respire lentement, profondément.',
    'Laisse les pensées s’éloigner.',
    'Tu t’enfonces doucement dans le matelas.',
    'Il n’y a plus rien à faire, juste te reposer.',
  ],
};

class Builder {
  t = 0;
  blocks: Block[] = [];
  cues: Cue[] = [];
  private used: Record<RelancePool, number> = { calm: 0, sophro: 0, pose: 0, sleep: 0 };

  /**
   * Remplit l'intervalle [from, end[ de relances pour qu'aucun silence ne dépasse `gap` secondes.
   * `from` = fin de la dernière phrase dite. Renvoie la fin de la dernière relance.
   */
  relance(from: number, end: number, pool: RelancePool, gap = MAX_GAP): number {
    const list = RELANCES[pool];
    // Fin réelle de la dernière phrase déjà prévue (ex. fin d'expiration d'un exercice).
    let last = this.cues.reduce((m, c) => (c.say && c.t < end ? Math.max(m, c.t + speakSeconds(c.say)) : m), -Infinity);
    if (!Number.isFinite(last)) last = from - GAP;
    const g = gap - 0.5;
    while (end - last > g) {
      const say = list[this.used[pool]++ % list.length];
      const len = speakSeconds(say);
      // Relances régulièrement espacées dans le silence restant.
      const n = Math.ceil((end - last) / (g + len));
      const at = Math.max(from, last + Math.max(GAP, (end - last - n * len) / (n + 1)));
      if (at + len + GAP > end) break;
      this.cues.push({ t: at, say, kind: 'guide' });
      last = at + len;
    }
    return last + GAP;
  }


  talk(lines: string[], caption: string, pattern: BreathPattern = CALM) {
    const start = this.t;
    let t = start;
    for (const say of lines) {
      this.cues.push({ t, say, kind: 'guide' });
      t += speakSeconds(say) + GAP;
    }
    this.blocks.push({ kind: 'talk', start, seconds: t - start, pattern, caption });
    this.t = t;
  }

  /** Respiration rythmée pendant ~seconds (arrondi au cycle entier, au moins 1 cycle). */
  breath(p: BreathPattern, seconds: number, caption: string, voiced = Infinity) {
    const c = cycleSeconds(p);
    const cycles = Math.max(1, Math.round(seconds / c));
    const start = this.t;
    for (let i = 0; i < Math.min(voiced, cycles); i++) {
      const s = start + i * c;
      this.cues.push({ t: s, say: 'Inspire', kind: 'breath' });
      if (p.hold) this.cues.push({ t: s + p.inhale, say: 'Retiens', kind: 'breath' });
      this.cues.push({ t: s + p.inhale + p.hold, say: 'Expire', kind: 'breath' });
      if (p.holdOut) this.cues.push({ t: s + p.inhale + p.hold + p.exhale, say: 'Bloque', kind: 'breath' });
    }
    this.blocks.push({ kind: 'breath', start, seconds: cycles * c, pattern: p, caption });
    this.t = start + cycles * c;
  }

  /** Une consigne suivie de silence (pleine conscience, scan corporel). */
  free(say: string, seconds: number, caption: string, pool: RelancePool = 'calm', gap = MAX_GAP) {
    const start = this.t;
    this.cues.push({ t: start, say, kind: 'guide' });
    const dur = Math.max(seconds, speakSeconds(say) + GAP);
    this.relance(start + speakSeconds(say) + GAP, start + dur, pool, gap);
    this.blocks.push({ kind: 'free', start, seconds: dur, pattern: CALM, caption });
    this.t = start + dur;
  }

  /** Exercice de sophrologie : mise en place, puis répétitions inspire / mouvement en rétention / expire. */
  exercise(ex: SophroExercise, integration: number) {
    const start = this.t;
    let t = start;
    for (const say of ex.setup) {
      this.cues.push({ t, say, kind: 'guide' });
      t += speakSeconds(say) + GAP;
    }
    const action = speakSeconds(ex.action) + GAP;
    const release = speakSeconds(ex.release) + GAP;
    if (ex.hold > 0) {
      const hold = Math.max(ex.hold, action);
      const p: BreathPattern = { inhale: 3, hold, exhale: Math.max(4, release), holdOut: 2 };
      const lead = t - start;
      for (let i = 0; i < ex.reps; i++) {
        const s = t + i * cycleSeconds(p);
        this.cues.push({ t: s, say: 'Inspire', kind: 'guide' });
        this.cues.push({ t: s + p.inhale, say: ex.action, kind: 'guide' });
        this.cues.push({ t: s + p.inhale + p.hold, say: i === ex.reps - 1 ? ex.release : 'Expire et relâche.', kind: 'guide' });
      }
      const dur = lead + ex.reps * cycleSeconds(p);
      // Le cercle suit le rythme de l'exercice ; la mise en place reste en respiration libre.
      if (lead > 0) this.blocks.push({ kind: 'talk', start, seconds: lead, pattern: CALM, caption: 'Mise en place', title: ex.name });
      this.blocks.push({ kind: 'exercise', start: t, seconds: dur - lead, pattern: p, caption: ex.name, title: ex.name });
      t = start + dur;
    } else {
      this.cues.push({ t, say: ex.action, kind: 'guide' });
      const end = t + Math.max(20, action);
      this.relance(t + action, end, 'sophro');
      t = end;
      this.cues.push({ t, say: ex.release, kind: 'guide' });
      t += release;
      this.blocks.push({ kind: 'exercise', start, seconds: t - start, pattern: CALM, caption: ex.name, title: ex.name });
    }
    this.t = t;
    // Phase d'intégration : on accueille les sensations, avec des relances douces.
    if (integration > 0) {
      this.relance(t, t + integration, 'sophro');
      this.blocks.push({ kind: 'free', start: t, seconds: integration, pattern: CALM, caption: 'Accueille les sensations', title: ex.name });
      this.t = t + integration;
    }
  }

  /** Posture de yoga / exercice de Pilates tenu `seconds` (par côté si bilatéral). */
  pose(p: Pose, seconds: number, next?: Pose) {
    const sides: (string | undefined)[] = p.sides ? ['Côté droit', 'Côté gauche'] : [undefined];
    sides.forEach((side, i) => {
      const start = this.t;
      const lines = i === 0 ? [p.name + (side ? ', côté droit.' : '.'), ...p.say] : ['Change de côté.'];
      let t = start;
      for (const say of lines) {
        this.cues.push({ t, say, kind: 'guide' });
        t += speakSeconds(say) + GAP;
      }
      const spoken = t - start;
      const tipLen = speakSeconds(p.tip) + GAP;
      const end = start + Math.max(seconds, spoken + tipLen + 4);
      // Conseil de placement juste après l'entrée, puis relances jusqu'à la fin de la tenue.
      const tipAt = Math.min(t + 4, end - tipLen);
      this.cues.push({ t: tipAt, say: p.tip, kind: 'guide' });
      const endLine = 'Encore quelques secondes.';
      const endLen = speakSeconds(endLine) + GAP;
      const long = end - (tipAt + tipLen) > 18 + endLen;
      const after = this.relance(tipAt + tipLen, long ? end - endLen - 2 : end, 'pose');
      if (long && end - endLen - 2 >= after) this.cues.push({ t: end - endLen - 2, say: endLine, kind: 'guide' });
      const sub = [p.alt, side].filter(Boolean).join(' · ') || undefined;
      this.blocks.push({ kind: 'pose', start, seconds: end - start, pattern: CALM, caption: next ? `Ensuite : ${next.name}` : 'Dernière posture', title: p.name, sub });
      this.t = end;
    });
  }

  /** Durée parlée estimée d'une liste de phrases. */
  static talkSeconds(lines: string[]): number {
    return lines.reduce((s, l) => s + speakSeconds(l) + GAP, 0);
  }
}

/** Construit la séance : chronologie des blocs et annonces, pour un programme et une durée en minutes. */
export function buildMeditation(id: ProgramId, minutes: number): MeditationPlan {
  const target = Math.max(60, Math.round(minutes * 60));
  const b = new Builder();
  b.t = LEAD;
  const cat = programById(id).category;
  const outro = id === 'sommeil' ? [] : cat === 'sophro' ? DESOPHRONISATION : cat === 'meditation' ? OUTRO : POSE_OUTRO;
  const reserve = Builder.talkSeconds(outro) + 2;

  if (cat === 'yoga' || cat === 'pilates') {
    const poses = POSES[id] ?? YOGA_MATIN;
    b.talk([cat === 'yoga' ? 'Installe-toi sur ton tapis, pieds nus.' : 'Installe-toi sur un tapis. Garde le nombril rentré pendant toute la séance.', 'Respire par le nez, calmement, pendant chaque posture.'], 'Installe-toi');
    // Séance longue : on refait l'enchaînement (sauf la posture finale) plutôt que de tenir 2 min une planche.
    const weight = (p: Pose) => p.hold * (p.sides ? 2 : 1);
    const main = poses.slice(0, -1);
    const last = poses[poses.length - 1];
    const avail = target - b.t - reserve;
    const baseMain = main.reduce((s, p) => s + weight(p), 0);
    const rounds = Math.max(1, Math.min(3, Math.round((avail - weight(last)) / (baseMain * 1.3))));
    const k = Math.max(0.5, (avail - rounds * 6) / (rounds * baseMain + weight(last)));
    for (let r = 0; r < rounds; r++) {
      if (r > 0) b.talk([r === 1 ? 'Deuxième tour.' : 'Troisième et dernier tour.'], `Tour ${r + 1}/${rounds}`);
      main.forEach((p, i) => b.pose(p, p.hold * k, main[i + 1] ?? (r < rounds - 1 ? main[0] : last)));
    }
    b.pose(last, last.hold * k);
  } else if (cat === 'sophro') {
    buildSophro(b, id, target - reserve);
  } else if (id === 'coherence' || id === 'carre' || id === '478') {
    const p = programById(id).pattern;
    b.talk([INTRO[0], INTRO[1], patternIntro(p)], 'Installe-toi');
    const rest = target - b.t - reserve;
    // Mi-parcours : un rappel doux, puis on reprend le rythme (sans le compter à voix haute).
    const half = Math.max(cycleSeconds(p), rest / 2);
    b.breath(p, half, 'Suis le cercle');
    if (target - b.t - reserve > cycleSeconds(p) * 2) {
      b.talk(['Très bien. Garde ce rythme. Si ton esprit s’égare, reviens simplement au cercle.'], 'Suis le cercle', p);
      b.breath(p, target - b.t - reserve, 'Suis le cercle');
    }
  } else if (id === 'recup') {
    b.talk(['Allonge-toi ou assieds-toi, et laisse ton corps redescendre.', patternIntro(RECUP)], 'Récupère');
    const parts = RECUP_PARTS;
    const breathPart = Math.max(30, (target - b.t - reserve) * 0.4);
    b.breath(RECUP, breathPart, 'Expire plus long');
    const each = (target - b.t - reserve) / parts.length;
    for (const say of parts) b.free(say, each, 'Relâche');
  } else if (id === 'scan') {
    b.talk([...INTRO, 'Prends trois respirations profondes.'], 'Installe-toi');
    b.breath(CALM, 30, 'Respire profondément');
    const each = (target - b.t - reserve) / BODY_PARTS.length;
    for (const say of BODY_PARTS) b.free(say, each, 'Scan corporel');
  } else if (id === 'pleine') {
    b.talk([...INTRO, 'Porte ton attention sur ta respiration, sans chercher à la modifier.'], 'Installe-toi');
    const avail = target - b.t - reserve;
    // Un rappel toutes les ~60-90 s selon la durée.
    const n = Math.max(3, Math.min(MINDFUL_REMINDERS.length, Math.round(avail / 75)));
    const each = avail / n;
    for (let i = 0; i < n; i++) b.free(MINDFUL_REMINDERS[i], each, 'Observe ton souffle');
  } else {
    // Endormissement : 4-7-8 puis relâchement, voix qui se fait rare, fin sans cloche.
    b.talk(['Allonge-toi dans ton lit, sur le dos ou sur le côté.', INTRO[1], patternIntro(P478)], 'Installe-toi');
    b.breath(P478, cycleSeconds(P478) * 4, 'Respiration 4-7-8', 4);
    const parts = BODY_PARTS.slice(1, 11);
    const scanSeconds = (target - b.t) * 0.7;
    const each = scanSeconds / parts.length;
    for (const say of parts) b.free(say, each, 'Relâche', 'sleep', MAX_GAP_SLEEP);
    b.free('Laisse-toi glisser vers le sommeil. Il n’y a plus rien à faire.', target - b.t, 'Bonne nuit', 'sleep', MAX_GAP_SLEEP);
  }

  if (outro.length) b.talk(outro, 'Reviens doucement');
  const total = Math.round(b.t + 2);
  b.cues.unshift({ t: 0, say: '', kind: 'bell' });
  if (id !== 'sommeil') b.cues.push({ t: total - 1, say: '', kind: 'bell' });
  b.cues.sort((x, y) => x.t - y.t);
  return { program: id, total, blocks: b.blocks, cues: b.cues };
}

const POSE_OUTRO = ['C’est terminé. Prends un moment pour sentir les effets de la séance.', 'Bravo, et merci pour ce moment pour toi.'];

const POSES: Partial<Record<ProgramId, Pose[]>> = {
  'yoga-matin': YOGA_MATIN,
  'yoga-recup': YOGA_RECUP,
  'pilates-core': PILATES_CORE,
  'pilates-dos': PILATES_DOS,
};

function buildSophro(b: Builder, id: ProgramId, end: number) {
  if (id === 'sophro-dyn' || id === 'sophro-stress') {
    const list = id === 'sophro-dyn' ? SOPHRO_DYNAMIC : SOPHRO_STRESS;
    b.talk(['Mets-toi debout, ou assis si tu préfères, les yeux fermés si possible.', 'Chaque exercice suit le même rythme : tu inspires, tu bouges en retenant l’air, puis tu relâches en soufflant.'], 'Installe-toi');
    // Durée fixe des exercices, le reste en intégration (silence) et en lieu ressource si la séance est longue.
    const probe = new Builder();
    for (const ex of list) probe.exercise(ex, 0);
    const free = end - b.t - probe.t;
    const integration = Math.max(8, Math.min(18, (free * 0.6) / list.length));
    for (const ex of list) b.exercise(ex, integration);
    const left = end - b.t;
    if (id === 'sophro-stress' || left < 40) {
      b.free('Imagine que tu es entouré d’un calme profond. Respire cette sérénité.', Math.max(15, left), 'Accueille le calme', 'sophro');
    } else {
      const each = left / LIEU_RESSOURCE.length;
      for (const say of LIEU_RESSOURCE) b.free(say, each, 'Lieu ressource', 'sophro');
    }
    return;
  }
  b.talk(['Assieds-toi confortablement, le dos droit, les pieds à plat. Ferme les yeux.'], 'Installe-toi');
  b.breath(CALM, 30, 'Respire profondément');
  const visu = id === 'sophro-prepa' ? PREPA_MENTALE : LIEU_RESSOURCE;
  const avail = end - b.t;
  const each = avail / (SOPHRONISATION.length + visu.length * 1.5);
  for (const say of SOPHRONISATION) b.free(say, each, 'Sophronisation', 'sophro');
  for (const say of visu) b.free(say, each * 1.5, id === 'sophro-prepa' ? 'Visualisation' : 'Lieu ressource', 'sophro');
}

/** Bloc en cours à l'instant t, et temps écoulé dans ce bloc. */
export function blockAt(plan: MeditationPlan, t: number): { index: number; offset: number } | null {
  if (t < 0 || t >= plan.total) return null;
  for (let i = plan.blocks.length - 1; i >= 0; i--) {
    if (t >= plan.blocks[i].start) return { index: i, offset: t - plan.blocks[i].start };
  }
  return { index: 0, offset: 0 };
}

/* ------------------------------ Historique ------------------------------ */

export interface MeditationLog {
  date: string; // AAAA-MM-JJ
  program: ProgramId;
  minutes: number;
}

/** Série de jours consécutifs avec au moins une méditation, jusqu'à aujourd'hui (ou hier). */
export function streak(logs: MeditationLog[], today: string): number {
  const days = new Set(logs.map((l) => l.date));
  const d = new Date(today + 'T12:00:00');
  if (!days.has(today)) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function minutesSince(logs: MeditationLog[], fromISO: string): number {
  return Math.round(logs.filter((l) => l.date >= fromISO).reduce((s, l) => s + l.minutes, 0));
}

/** Toutes les phrases que les séances peuvent prononcer (pour générer les pistes audio). */
export function allPhrases(): string[] {
  const set = new Set<string>();
  for (const p of PROGRAMS) for (const m of p.durations) for (const c of buildMeditation(p.id, m).cues) if (c.say) set.add(c.say);
  return [...set].sort();
}
