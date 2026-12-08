/** Humeurs de la mascotte et ses répliques. */
export type Mood = 'joie' | 'content' | 'bof' | 'beurk' | 'fatigue' | 'dodo';

export const MOOD_EMOJI: Record<Mood, string> = { joie: '🤩', content: '👍', bof: '🤔', beurk: '🤢', fatigue: '🥱', dodo: '😴' };

/** Petit hachage stable : la même réplique pour le même produit (pas de changement à chaque rendu). */
const pick = <T,>(list: T[], seed: string) => {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return list[Math.abs(h) % list.length];
};

export function moodForScore(score: number): 'joie' | 'content' | 'bof' | 'beurk' {
  return score >= 75 ? 'joie' : score >= 50 ? 'content' : score >= 25 ? 'bof' : 'beurk';
}

const SCAN_LINES: Record<'joie' | 'content' | 'bof' | 'beurk', string[]> = {
  joie: [
    'Excellent choix ! Du carburant de champion 💪',
    'Ça, c’est validé par le coach ! 🏆',
    'Top ! Ton corps va adorer 💚',
    'Parfait pour tes objectifs, fonce !',
  ],
  content: [
    'Pas mal du tout ! Un bon choix 👍',
    'C’est correct, ça passe très bien.',
    'Bon produit, garde l’équilibre et c’est parfait.',
  ],
  bof: [
    'Hmm… avec modération, d’accord ? 🤔',
    'Pas terrible… Une alternative mieux notée existe sûrement.',
    'Ça peut dépanner, mais pas tous les jours !',
  ],
  beurk: [
    'Aïe… à garder pour les exceptions 😬',
    'Mon coach intérieur dit non ! 🙅',
    'Oula, celui-là ne va pas t’aider à progresser…',
    'Plaisir coupable ? Alors petite portion !',
  ],
};

export interface ScanContext {
  code: string;
  score: number;
  capped: boolean;
  negatives: string[];
}

export function scanReaction(c: ScanContext): { mood: Mood; text: string } {
  const mood = moodForScore(c.score);
  let text = pick(SCAN_LINES[mood], c.code);
  if (c.capped) text = 'Attention, il contient un additif à éviter ⚠️ Regarde la liste plus bas.';
  else if (mood !== 'joie' && c.negatives.includes('Très sucré')) text += ' Beaucoup de sucre là-dedans 🍬';
  else if (mood !== 'joie' && c.negatives.includes('Trop salé')) text += ' Et pas mal de sel 🧂';
  return { mood, text };
}

export interface CoachContext {
  hour: number;
  consumed: number;
  target: number;
  sets: number;
  sessions: number;
  burned: number;
  /** Dernière nuit (minutes de sommeil) et score, si connus. */
  sleepMin?: number | null;
  sleepScore?: number | null;
  sleepGoal?: number;
  /** Heure du coucher conseillée (minutes depuis minuit, peut être négative = avant minuit). */
  bedtimeMin?: number;
  /** Calories du dîner déjà noté. */
  dinnerKcal?: number;
  waterMl?: number;
  waterGoal?: number;
}

const fmtH = (m: number) => `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')}`;

/** Message du coach sur l'écran d'accueil. */
export function coachMessage(c: CoachContext): { mood: Mood; text: string } {
  const greet = c.hour < 5 ? 'Encore debout ?' : c.hour < 12 ? 'Bonjour !' : c.hour < 18 ? 'Salut !' : 'Bonsoir !';
  const seed = `${new Date().toDateString()}-${c.sessions}`;
  const nowMin = c.hour * 60 + new Date().getMinutes();
  // Soir : bientôt l'heure du coucher.
  if (c.bedtimeMin !== undefined) {
    const bed = ((c.bedtimeMin % 1440) + 1440) % 1440;
    const until = (bed - nowMin + 1440) % 1440;
    if (until <= 45 || (c.hour < 4 && until > 1200))
      return { mood: 'dodo', text: `${greet} Bientôt l’heure de dormir (coucher conseillé à ${Math.floor(bed / 60)}h${String(bed % 60).padStart(2, '0')}) 😴` };
  }
  if (c.hour >= 20 && (c.dinnerKcal ?? 0) > 900)
    return { mood: 'bof', text: `${greet} Dîner copieux ce soir (${c.dinnerKcal} kcal) : ça peut gêner ton sommeil, prends le temps de digérer 🌙` };
  // Après-midi : pense à boire.
  if (c.hour >= 15 && c.hour < 21 && c.waterGoal && (c.waterMl ?? 0) < c.waterGoal * (c.hour >= 18 ? 0.6 : 0.4))
    return { mood: 'bof', text: `${greet} Seulement ${((c.waterMl ?? 0) / 1000).toFixed(1).replace('.', ',')} L d’eau aujourd’hui… un grand verre ? 💧` };
  // Matin : réaction à la nuit.
  if (c.hour < 12 && c.sessions === 0 && c.sleepMin != null && c.sleepMin > 0) {
    const goal = c.sleepGoal ?? 450;
    if (c.sleepMin < goal - 90 || (c.sleepScore ?? 100) < 50)
      return { mood: 'fatigue', text: `${greet} Courte nuit (${fmtH(c.sleepMin)})… On y va doucement aujourd’hui, séance légère ? 🥱` };
    if ((c.sleepScore ?? 0) >= 85)
      return { mood: 'joie', text: `${greet} Super nuit (${fmtH(c.sleepMin)}, score ${c.sleepScore}) ! Tu es en pleine forme 🔋` };
  }
  if (c.target > 0 && c.consumed > c.target * 1.1)
    return { mood: 'bof', text: `${greet} On a dépassé l’objectif calorique aujourd’hui… Une petite marche ? 🚶` };
  if (c.sessions > 0)
    return {
      mood: 'joie',
      text: `${greet} Séance faite${c.burned ? ` (≈ ${c.burned} kcal brûlées)` : ''}, je suis fier de toi ! 🔥`,
    };
  if (c.consumed === 0)
    return {
      mood: 'content',
      text: c.hour < 11 ? `${greet} Un bon petit-déj pour bien démarrer ?` : `${greet} Pense à noter ce que tu manges 📝`,
    };
  if (c.target > 0 && c.consumed >= c.target * 0.9)
    return { mood: 'content', text: `${greet} Objectif calorique presque atteint, bien géré 👌` };
  return {
    mood: 'content',
    text:
      c.hour >= 17
        ? pick([`${greet} Il reste du temps pour une séance 💪`, `${greet} On bouge un peu avant le dîner ?`], seed)
        : pick([`${greet} Prêt à t’entraîner aujourd’hui ?`, `${greet} On s’hydrate, on bouge, on gère 💧`], seed),
  };
}

const WORKOUT_LINES = [
  'Séance validée, bravo ! 🔥',
  'Énorme ! Tu progresses à chaque séance 💪',
  'Et une de plus ! Récupère bien 😎',
  'Quelle séance ! Je suis épuisé rien qu’à te regarder 😅',
];
export const workoutLine = (seed: string) => pick(WORKOUT_LINES, seed);
