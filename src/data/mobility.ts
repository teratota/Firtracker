/** Routines guidées d'échauffement, d'étirements et de mobilité (chronométrées). */

export interface MobilityStep {
  name: string;
  sec: number;
  emoji: string;
  tip: string;
  /** Exercice à faire de chaque côté : la durée est doublée, avec un signal au changement. */
  sides?: boolean;
  /** Nom d'exercice qui possède une animation (images de démonstration), si différent. */
  anim?: string;
}

export interface MobilityRoutine {
  id: string;
  name: string;
  emoji: string;
  when: string;
  steps: MobilityStep[];
}

export const MOBILITY_ROUTINES: MobilityRoutine[] = [
  {
    id: 'echauffement',
    name: 'Échauffement complet',
    emoji: '🔥',
    when: 'Avant une séance de musculation ou de course',
    steps: [
      { name: 'Jumping jacks', sec: 45, emoji: '⭐', tip: 'Rythme tranquille au début, puis accélère.', anim: 'Jumping jacks' },
      { name: 'Moulinets des bras', sec: 30, emoji: '🔄', tip: 'Grands cercles vers l’avant puis vers l’arrière.' },
      { name: 'Rotations du bassin', sec: 30, emoji: '🌀', tip: 'Mains sur les hanches, cercles amples dans les deux sens.' },
      { name: 'Squats poids du corps', sec: 40, emoji: '🦵', tip: 'Descends progressivement plus bas à chaque répétition.', anim: 'Squats poids du corps' },
      { name: 'Fentes alternées', sec: 40, emoji: '🚶', tip: 'Genou arrière qui frôle le sol, buste droit.', anim: 'Fentes' },
      { name: 'Montées de genoux', sec: 30, emoji: '🏃', tip: 'Genoux à hauteur de hanches, bras actifs.' },
      { name: 'Mountain climbers', sec: 30, emoji: '⛰️', tip: 'Gainage solide, genoux vers la poitrine.', anim: 'Mountain climbers' },
      { name: 'Pompes', sec: 30, emoji: '💪', tip: 'Quelques pompes faciles (sur les genoux si besoin).', anim: 'Pompes' },
      { name: 'Gainage', sec: 30, emoji: '🧱', tip: 'Corps aligné, fessiers et abdos serrés.', anim: 'Gainage' },
    ],
  },
  {
    id: 'etirements_bas',
    name: 'Étirements bas du corps',
    emoji: '🧘',
    when: 'Après la course, le vélo ou une séance jambes',
    steps: [
      { name: 'Quadriceps debout', sec: 30, sides: true, emoji: '🦩', tip: 'Talon vers la fesse, genoux serrés, bassin rentré.' },
      { name: 'Ischio-jambiers', sec: 30, sides: true, emoji: '🙇', tip: 'Jambe tendue devant, penche le buste dos plat.' },
      { name: 'Mollets au mur', sec: 30, sides: true, emoji: '🧱', tip: 'Jambe arrière tendue, talon au sol, pousse le mur.' },
      { name: 'Fléchisseurs de hanche', sec: 30, sides: true, emoji: '🧎', tip: 'En fente genou au sol, avance le bassin doucement.' },
      { name: 'Fessiers (figure 4)', sec: 30, sides: true, emoji: '4️⃣', tip: 'Allongé, cheville sur le genou opposé, tire la cuisse vers toi.' },
      { name: 'Adducteurs (papillon)', sec: 40, emoji: '🦋', tip: 'Assis, plantes de pieds jointes, genoux vers le sol.' },
      { name: 'Posture de l’enfant', sec: 40, emoji: '🙏', tip: 'Fesses sur les talons, bras devant, respire lentement.' },
    ],
  },
  {
    id: 'etirements_haut',
    name: 'Étirements haut du corps',
    emoji: '🤸',
    when: 'Après une séance pecs, dos, épaules ou bras',
    steps: [
      { name: 'Pectoraux à la porte', sec: 30, sides: true, emoji: '🚪', tip: 'Avant-bras contre le chambranle, avance doucement le buste.' },
      { name: 'Épaule bras croisé', sec: 30, sides: true, emoji: '🤝', tip: 'Bras tendu devant la poitrine, tire avec l’autre main.' },
      { name: 'Triceps derrière la tête', sec: 30, sides: true, emoji: '💁', tip: 'Coude vers le plafond, main entre les omoplates.' },
      { name: 'Grand dorsal', sec: 30, sides: true, emoji: '🌙', tip: 'Bras au-dessus de la tête, penche-toi sur le côté.' },
      { name: 'Chat-vache', sec: 40, emoji: '🐈', tip: 'À quatre pattes, alterne dos rond et dos creux avec la respiration.' },
      { name: 'Nuque', sec: 30, sides: true, emoji: '🙆', tip: 'Oreille vers l’épaule, épaule opposée relâchée.' },
      { name: 'Avant-bras', sec: 30, sides: true, emoji: '✋', tip: 'Bras tendu, tire les doigts vers toi, paume vers l’avant.' },
    ],
  },
  {
    id: 'mobilite_matin',
    name: 'Réveil mobilité (5 min)',
    emoji: '🌅',
    when: 'Le matin ou après une longue journée assise',
    steps: [
      { name: 'Respiration profonde', sec: 30, emoji: '🌬️', tip: 'Inspire 4 s par le nez, expire 6 s par la bouche.' },
      { name: 'Chat-vache', sec: 40, emoji: '🐈', tip: 'Mouvement lent, vertèbre par vertèbre.' },
      { name: 'Rotations thoraciques', sec: 30, sides: true, emoji: '🌀', tip: 'À quatre pattes, main derrière la tête, ouvre le coude vers le plafond.' },
      { name: 'Fente avec rotation', sec: 30, sides: true, emoji: '🧭', tip: 'En fente basse, tourne le buste vers la jambe avant.' },
      { name: 'Squat profond tenu', sec: 40, emoji: '🪑', tip: 'Talons au sol, coudes poussent les genoux vers l’extérieur.' },
      { name: 'Chien tête en bas', sec: 40, emoji: '🐕', tip: 'Fesses vers le plafond, pédale doucement avec les talons.' },
      { name: 'Posture de l’enfant', sec: 40, emoji: '🙏', tip: 'Relâche le dos et les épaules.' },
    ],
  },
];

export const routineSeconds = (r: MobilityRoutine) => r.steps.reduce((t, s) => t + s.sec * (s.sides ? 2 : 1), 0);
