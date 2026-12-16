/**
 * Contenu des séances « mouvement » du mode détente : exercices de sophrologie (relaxation
 * dynamique), postures de yoga et exercices de Pilates. Données pures, sans dépendance.
 */

/** Exercice de sophrologie : inspiration, rétention avec un mouvement, expiration qui relâche. */
export interface SophroExercise {
  name: string;
  /** Mise en place, lue avant la première répétition. */
  setup: string[];
  /** Consigne dite au début de la rétention (le mouvement). */
  action: string;
  /** Rétention en secondes (le temps du mouvement). */
  hold: number;
  reps: number;
  /** Phrase de l'expiration. */
  release: string;
}

/** Posture de yoga ou exercice de Pilates, tenu ou répété pendant une durée. */
export interface Pose {
  name: string;
  /** Nom d'origine (sanskrit pour le yoga). */
  alt?: string;
  /** Mise en place, lue à l'entrée dans la posture. */
  say: string[];
  /** Rappel au milieu de la posture. */
  tip: string;
  /** Durée de base (s), mise à l'échelle selon la durée choisie. */
  hold: number;
  /** Posture à faire des deux côtés (droite puis gauche). */
  sides?: boolean;
}

/* ------------------------------ Sophrologie ------------------------------ */

export const SOPHRO_DYNAMIC: SophroExercise[] = [
  {
    name: 'Pompage des épaules',
    setup: ['Debout, pieds écartés de la largeur du bassin, bras le long du corps.'],
    action: 'Retiens l’air et hausse les épaules plusieurs fois, vers les oreilles.',
    hold: 6,
    reps: 3,
    release: 'Expire en relâchant d’un coup les épaules. Accueille les sensations.',
  },
  {
    name: 'Rotation de la tête',
    setup: ['Respire librement. Tu vas faire tourner la tête très lentement.'],
    action: 'Fais un grand cercle avec la tête, dans un sens, puis dans l’autre, sans forcer.',
    hold: 0,
    reps: 1,
    release: 'Ramène la tête au centre et observe la nuque.',
  },
  {
    name: 'Le hérisson',
    setup: ['Debout, les bras devant toi.'],
    action: 'Retiens l’air et contracte tout le corps : poings, bras, ventre, jambes, visage.',
    hold: 6,
    reps: 3,
    release: 'Souffle fort par la bouche et relâche tout. Sens la détente se répandre.',
  },
  {
    name: 'Le moulin',
    setup: ['Laisse pendre le bras droit le long du corps.'],
    action: 'Retiens l’air et fais tourner le bras droit comme un moulin, en grands cercles.',
    hold: 6,
    reps: 2,
    release: 'Expire, laisse retomber le bras. Compare les deux côtés.',
  },
  {
    name: 'Le moulin, côté gauche',
    setup: ['Même chose avec le bras gauche.'],
    action: 'Retiens l’air et fais tourner le bras gauche en grands cercles.',
    hold: 6,
    reps: 2,
    release: 'Expire, laisse retomber le bras. Ressens tes deux bras, chauds et légers.',
  },
];

export const SOPHRO_STRESS: SophroExercise[] = [
  {
    name: 'Le sac de sable',
    setup: ['Debout ou assis, le dos droit. Pense à ce qui te tend en ce moment.'],
    action: 'Retiens l’air et serre les poings, en y rassemblant toutes tes tensions.',
    hold: 5,
    reps: 3,
    release: 'Souffle fort et ouvre les mains : laisse le stress s’écouler comme du sable.',
  },
  {
    name: 'Le soufflet',
    setup: ['Pose les mains sur le ventre.'],
    action: 'Retiens l’air et gonfle puis rentre le ventre plusieurs fois, comme un soufflet.',
    hold: 5,
    reps: 3,
    release: 'Expire lentement. Le ventre est souple et chaud.',
  },
];

/** Sophronisation de base : relâchement zone par zone, comme dans une séance de sophrologie. */
export const SOPHRONISATION = [
  'Ferme les yeux. Détends le front, les sourcils, les paupières.',
  'Relâche les joues, la mâchoire, la langue. Le visage devient lisse et paisible.',
  'Détends la nuque, les épaules, les bras jusqu’au bout des doigts.',
  'Relâche la poitrine, le dos, le ventre. La respiration est calme et régulière.',
  'Détends le bassin, les jambes, jusqu’aux pieds. Ton corps tout entier est relâché.',
];

export const LIEU_RESSOURCE = [
  'Imagine maintenant un lieu où tu te sens parfaitement bien, réel ou imaginaire.',
  'Observe les couleurs, la lumière, les formes autour de toi.',
  'Écoute les sons de ce lieu. Sens la température de l’air sur ta peau.',
  'Laisse ce sentiment de calme et de sécurité remplir tout ton corps.',
  'Ce lieu est à toi. Tu peux y revenir quand tu veux, en quelques respirations.',
];

export const PREPA_MENTALE = [
  'Pense à ta prochaine séance d’entraînement.',
  'Visualise-toi en train d’arriver, motivé, avec de l’énergie.',
  'Vois chaque mouvement exécuté avec une technique parfaite, fluide et puissant.',
  'Sens la force dans tes muscles, ton souffle maîtrisé, ta concentration.',
  'Imagine la fin de la séance : la fierté, la satisfaction du travail accompli.',
  'Joins le pouce et l’index et associe ce geste à ce sentiment de confiance.',
];

export const DESOPHRONISATION = [
  'Prends une grande inspiration et étire-toi, comme au réveil.',
  'Bouge les mains, les pieds. Garde avec toi ce calme et cette énergie.',
  'Ouvre les yeux quand tu es prêt.',
];

/* ------------------------------ Yoga ------------------------------ */

export const YOGA_MATIN: Pose[] = [
  { name: 'Posture de la montagne', alt: 'Tadasana', say: ['Debout, pieds joints, le poids bien réparti. Grandis-toi par le sommet du crâne.'], tip: 'Épaules basses, respire profondément.', hold: 30 },
  { name: 'Salutation des bras', alt: 'Urdhva Hastasana', say: ['Inspire et monte les bras au-dessus de la tête, paumes face à face.'], tip: 'Étire tout le côté du corps, sans cambrer.', hold: 20 },
  { name: 'Flexion avant debout', alt: 'Uttanasana', say: ['Expire et penche-toi en avant depuis les hanches. Genoux fléchis si besoin.'], tip: 'Laisse pendre la tête, relâche la nuque.', hold: 30 },
  { name: 'Chien tête en bas', alt: 'Adho Mukha Svanasana', say: ['Mains au sol, recule les pieds. Pousse les hanches vers le haut et l’arrière.'], tip: 'Pousse le sol avec les mains, les talons vers le bas.', hold: 40 },
  { name: 'Cobra', alt: 'Bhujangasana', say: ['Allonge-toi sur le ventre, mains sous les épaules. Inspire et soulève la poitrine.'], tip: 'Coudes près du corps, épaules loin des oreilles.', hold: 25 },
  { name: 'Posture de l’enfant', alt: 'Balasana', say: ['Assieds-toi sur les talons, front au sol, bras allongés devant.'], tip: 'Respire dans le dos, sens-le s’élargir.', hold: 30 },
  { name: 'Guerrier un', alt: 'Virabhadrasana I', say: ['Grand pas en avant, genou avant fléchi au-dessus de la cheville. Monte les bras.'], tip: 'Bassin face à l’avant, jambe arrière solide.', hold: 30, sides: true },
  { name: 'Guerrier deux', alt: 'Virabhadrasana II', say: ['Ouvre le bassin sur le côté, bras à l’horizontale. Regard au-dessus de la main avant.'], tip: 'Le genou avant reste aligné avec le pied.', hold: 30, sides: true },
  { name: 'Posture de l’arbre', alt: 'Vrksasana', say: ['Pose le pied sur l’intérieur de la cuisse ou du mollet, jamais sur le genou. Mains jointes.'], tip: 'Fixe un point devant toi pour l’équilibre.', hold: 30, sides: true },
  { name: 'Relaxation finale', alt: 'Savasana', say: ['Allonge-toi sur le dos, bras le long du corps, paumes vers le ciel. Ferme les yeux.'], tip: 'Laisse le corps devenir lourd. Ne fais plus rien.', hold: 60 },
];

export const YOGA_RECUP: Pose[] = [
  { name: 'Posture de l’enfant', alt: 'Balasana', say: ['À genoux, assieds-toi sur les talons, front au sol, bras devant.'], tip: 'Laisse le dos s’arrondir à chaque expiration.', hold: 40 },
  { name: 'Chat et vache', alt: 'Marjaryasana', say: ['À quatre pattes. Inspire en creusant le dos, expire en l’arrondissant.'], tip: 'Bouge au rythme de ton souffle, vertèbre par vertèbre.', hold: 40 },
  { name: 'Fente basse', alt: 'Anjaneyasana', say: ['Un pied devant, genou arrière au sol. Avance doucement le bassin.'], tip: 'Sens l’étirement à l’avant de la hanche arrière.', hold: 40, sides: true },
  { name: 'Pigeon', alt: 'Eka Pada Rajakapotasana', say: ['Jambe avant pliée devant toi, jambe arrière tendue. Descends le buste si c’est possible.'], tip: 'Étirement du fessier : respire dedans, sans forcer.', hold: 50, sides: true },
  { name: 'Pince assise', alt: 'Paschimottanasana', say: ['Assis jambes tendues, penche-toi en avant, dos long.'], tip: 'Genoux fléchis si les ischios tirent trop.', hold: 45 },
  { name: 'Papillon', alt: 'Baddha Konasana', say: ['Plantes de pieds jointes, genoux ouverts. Tiens tes pieds.'], tip: 'Laisse les genoux descendre sous leur propre poids.', hold: 40 },
  { name: 'Torsion allongée', alt: 'Supta Matsyendrasana', say: ['Sur le dos, ramène un genou et laisse-le tomber de l’autre côté. Regard opposé.'], tip: 'Les deux épaules restent au sol.', hold: 40, sides: true },
  { name: 'Jambes contre le mur', alt: 'Viparita Karani', say: ['Allonge-toi, les jambes tendues contre un mur ou en l’air.'], tip: 'Idéal après les jambes : le sang redescend.', hold: 60 },
  { name: 'Relaxation finale', alt: 'Savasana', say: ['Allonge-toi sur le dos, bras écartés, paumes vers le ciel.'], tip: 'Laisse tout le corps se déposer.', hold: 60 },
];

/* ------------------------------ Pilates ------------------------------ */

export const PILATES_CORE: Pose[] = [
  { name: 'Respiration latérale', say: ['Sur le dos, genoux pliés, mains sur les côtes. Inspire en écartant les côtes, expire en rentrant le nombril.'], tip: 'Garde le ventre plat, le bas du dos posé.', hold: 40 },
  { name: 'Le Hundred', say: ['Décolle la tête et les épaules, jambes en table. Bats des bras : cinq battements à l’inspiration, cinq à l’expiration.'], tip: 'Regard vers le nombril, nuque longue.', hold: 50 },
  { name: 'Roll up', say: ['Bras au-dessus de la tête. Enroule-toi lentement jusqu’à t’asseoir, puis déroule vertèbre par vertèbre.'], tip: 'Contrôle la descente, sans élan.', hold: 45 },
  { name: 'Étirement d’une jambe', alt: 'Single leg stretch', say: ['Tête décollée. Ramène un genou vers la poitrine, l’autre jambe tendue, et alterne.'], tip: 'Le bassin reste immobile.', hold: 45 },
  { name: 'Étirement des deux jambes', alt: 'Double leg stretch', say: ['Genoux à la poitrine. Inspire en tendant bras et jambes, expire en ramenant tout.'], tip: 'Le bas du dos reste collé au sol.', hold: 40 },
  { name: 'Criss-cross', say: ['Mains derrière la tête. Amène le coude vers le genou opposé, en alternant.'], tip: 'Tourne depuis le buste, pas depuis le coude.', hold: 45 },
  { name: 'Planche', say: ['Sur les avant-bras et les pointes de pieds, le corps bien aligné.'], tip: 'Rentre le nombril, serre les fessiers, respire.', hold: 40 },
  { name: 'Swimming', say: ['Sur le ventre, bras et jambes tendus. Décolle-les et bats comme pour nager.'], tip: 'Allonge-toi plutôt que de te cambrer.', hold: 35 },
  { name: 'Repos de l’enfant', say: ['Assieds-toi sur les talons, front au sol, bras le long du corps.'], tip: 'Respire dans le bas du dos.', hold: 30 },
];

export const PILATES_DOS: Pose[] = [
  { name: 'Bascule du bassin', say: ['Sur le dos, genoux pliés. Expire en plaquant le bas du dos, inspire en revenant au neutre.'], tip: 'Petit mouvement, contrôlé.', hold: 35 },
  { name: 'Pont articulé', alt: 'Shoulder bridge', say: ['Expire et décolle le bassin vertèbre par vertèbre, puis redescends en déroulant.'], tip: 'Monte jusqu’aux omoplates, pas plus haut.', hold: 45 },
  { name: 'Chat', say: ['À quatre pattes. Expire en arrondissant le dos, inspire en revenant au dos plat.'], tip: 'Pousse le sol avec les mains.', hold: 35 },
  { name: 'Spine stretch', say: ['Assis jambes écartées, bras devant. Expire et enroule-toi vers l’avant, puis redresse-toi.'], tip: 'Grandis-toi avant de t’enrouler.', hold: 40 },
  { name: 'La scie', alt: 'Saw', say: ['Assis jambes écartées, bras en croix. Tourne, puis la main va vers le pied opposé.'], tip: 'Les deux fesses restent au sol.', hold: 40 },
  { name: 'Battements de jambe sur le côté', alt: 'Side kick', say: ['Allongé sur le côté, la jambe du dessus se balance d’avant en arrière.'], tip: 'Le buste ne bouge pas.', hold: 35, sides: true },
  { name: 'Le cygne', alt: 'Swan', say: ['Sur le ventre, mains sous les épaules. Allonge la colonne et soulève doucement le buste.'], tip: 'Le pubis reste au sol, nuque longue.', hold: 30 },
  { name: 'Swimming', say: ['Sur le ventre, décolle bras et jambes opposés et alterne, comme pour nager.'], tip: 'Ventre engagé, sans à-coups.', hold: 35 },
  { name: 'Repos de l’enfant', say: ['Assieds-toi sur les talons, front au sol, bras devant.'], tip: 'Relâche le dos complètement.', hold: 40 },
];
