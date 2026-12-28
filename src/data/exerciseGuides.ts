import type { Muscle } from './muscles';

/**
 * Fiches techniques des exercices de la bibliothèque : muscles sollicités (principaux / secondaires),
 * étapes d'exécution et erreurs fréquentes. Rédaction originale, conseils généraux (pas un avis médical).
 */
export interface ExerciseGuide {
  primary: Muscle[];
  secondary: Muscle[];
  steps: string[];
  mistakes: string[];
}

const g = (primary: Muscle[], secondary: Muscle[], steps: string[], mistakes: string[]): ExerciseGuide => ({
  primary,
  secondary,
  steps,
  mistakes,
});

export const GUIDES: Record<string, ExerciseGuide> = {
  /* ------------------------------ Pectoraux ------------------------------ */
  'Développé couché': g(['pectoraux'], ['triceps', 'epaules'], [
    'Allonge-toi, yeux sous la barre, pieds bien à plat au sol.',
    'Serre les omoplates et garde une légère cambrure, fesses sur le banc.',
    'Prends la barre un peu plus large que les épaules, descends-la contrôlée jusqu’au bas des pectoraux.',
    'Pousse en expirant jusqu’à bras tendus, sans verrouiller brutalement les coudes.',
  ], ['Coudes écartés à 90° (épaules en danger) : garde-les à ~45° du buste.', 'Faire rebondir la barre sur la poitrine.']),
  'Développé incliné': g(['pectoraux'], ['epaules', 'triceps'], [
    'Règle le banc entre 30 et 45°.',
    'Omoplates serrées, pieds au sol, prise un peu plus large que les épaules.',
    'Descends la barre vers le haut des pectoraux, sous les clavicules.',
    'Pousse en expirant, trajectoire légèrement vers le haut.',
  ], ['Banc trop incliné : l’exercice devient un développé épaules.', 'Décoller les fesses du banc pour pousser plus lourd.']),
  'Développé couché haltères': g(['pectoraux'], ['triceps', 'epaules'], [
    'Assieds-toi haltères sur les cuisses, allonge-toi en les ramenant contre la poitrine.',
    'Omoplates serrées, haltères au niveau des pectoraux, coudes à ~45°.',
    'Pousse vers le haut en rapprochant légèrement les haltères, en expirant.',
    'Redescends lentement jusqu’à sentir l’étirement des pectoraux.',
  ], ['Descendre trop bas en forçant l’épaule.', 'Laisser les haltères partir vers l’extérieur.']),
  'Écarté haltères': g(['pectoraux'], ['epaules'], [
    'Allongé, haltères au-dessus de la poitrine, paumes face à face.',
    'Garde les coudes légèrement fléchis tout le mouvement.',
    'Ouvre les bras en arc de cercle jusqu’à l’étirement des pectoraux.',
    'Remonte en « serrant un gros arbre » en expirant.',
  ], ['Plier les coudes au point de transformer l’exercice en développé.', 'Prendre trop lourd et descendre trop bas.']),
  'Écarté à la poulie': g(['pectoraux'], ['epaules'], [
    'Poulies hautes, une poignée dans chaque main, un pied en avant.',
    'Buste légèrement penché, coudes un peu fléchis.',
    'Ramène les mains devant toi en arc de cercle, serre les pectoraux une seconde.',
    'Reviens lentement en gardant la tension.',
  ], ['Tirer avec les bras au lieu de serrer la poitrine.', 'Se laisser emporter par les câbles au retour.']),
  'Pec deck': g(['pectoraux'], ['epaules'], [
    'Règle le siège pour avoir les poignées à hauteur de poitrine.',
    'Dos collé au dossier, coudes légèrement fléchis.',
    'Rapproche les bras devant toi en expirant, marque une pause.',
    'Reviens lentement sans laisser les charges se toucher.',
  ], ['Décoller le dos du dossier.', 'Aller trop loin en arrière au retour.']),
  'Pompes': g(['pectoraux'], ['triceps', 'epaules', 'abdos'], [
    'Mains un peu plus larges que les épaules, corps gainé de la tête aux pieds.',
    'Descends la poitrine près du sol, coudes à ~45° du corps.',
    'Pousse le sol en expirant jusqu’à bras tendus.',
    'Trop dur ? Pose les genoux au sol en gardant le buste aligné.',
  ], ['Bassin qui s’affaisse ou fesses en l’air.', 'Amplitude trop courte.']),
  'Pompes lestées': g(['pectoraux'], ['triceps', 'epaules', 'abdos'], [
    'Place un disque ou un sac lesté sur le haut du dos (aide d’un partenaire si possible).',
    'Même position que des pompes classiques, corps bien gainé.',
    'Descends contrôlé, pousse en expirant.',
  ], ['Lest posé sur les lombaires (cambrure).', 'Perdre le gainage sous la charge.']),
  'Dips': g(['pectoraux', 'triceps'], ['epaules'], [
    'Mains sur les barres parallèles, bras tendus, épaules basses.',
    'Penche légèrement le buste en avant pour cibler les pectoraux.',
    'Descends jusqu’à ce que les bras soient à environ 90°.',
    'Remonte en expirant sans hausser les épaules.',
  ], ['Descendre trop bas (épaules en souffrance).', 'Balancer les jambes pour remonter.']),

  /* --------------------------------- Dos --------------------------------- */
  'Tractions': g(['dorsaux'], ['biceps', 'avantbras', 'trapezes'], [
    'Suspends-toi bras tendus, prise un peu plus large que les épaules, paumes vers l’avant.',
    'Abaisse d’abord les épaules (omoplates vers le bas).',
    'Tire les coudes vers les hanches jusqu’à passer le menton au-dessus de la barre.',
    'Redescends lentement jusqu’à bras tendus.',
  ], ['Se balancer pour s’aider.', 'Demi-amplitude : remonter avant d’avoir les bras tendus.']),
  'Tirage vertical': g(['dorsaux'], ['biceps', 'trapezes'], [
    'Cuisses bloquées sous les boudins, prise large.',
    'Buste très légèrement penché en arrière, poitrine sortie.',
    'Tire la barre vers le haut de la poitrine en ramenant les coudes vers le bas.',
    'Remonte en contrôlant jusqu’à bras tendus.',
  ], ['Tirer derrière la nuque.', 'Se pencher très en arrière pour tricher.']),
  'Tirage horizontal': g(['dorsaux'], ['biceps', 'trapezes', 'lombaires'], [
    'Assis, pieds sur les cales, genoux légèrement fléchis, dos droit.',
    'Tire la poignée vers le nombril en serrant les omoplates.',
    'Garde les coudes près du corps.',
    'Reviens bras tendus en laissant les épaules s’avancer un peu.',
  ], ['Balancer le buste d’avant en arrière.', 'Arrondir le dos au retour.']),
  'Rowing barre': g(['dorsaux'], ['trapezes', 'biceps', 'lombaires'], [
    'Debout, genoux fléchis, buste penché à ~45°, dos plat.',
    'Prise un peu plus large que les épaules.',
    'Tire la barre vers le bas du ventre en serrant les omoplates.',
    'Redescends contrôlé sans arrondir le dos.',
  ], ['Dos rond : danger pour les lombaires.', 'Se redresser à chaque répétition.']),
  'Rowing haltère': g(['dorsaux'], ['biceps', 'trapezes'], [
    'Un genou et une main sur le banc, dos plat parallèle au sol.',
    'Haltère dans l’autre main, bras tendu.',
    'Tire le coude vers la hanche en expirant.',
    'Redescends lentement, puis change de côté.',
  ], ['Tourner le buste pour monter la charge.', 'Tirer avec le bras plutôt qu’avec le dos.']),
  'Soulevé de terre': g(['lombaires', 'fessiers', 'ischios'], ['dorsaux', 'trapezes', 'quadriceps', 'avantbras'], [
    'Pieds largeur de hanches, barre au-dessus du milieu des pieds.',
    'Attrape la barre, hanches en arrière, dos plat et poitrine sortie.',
    'Pousse dans le sol et ramène la barre le long des jambes jusqu’à être debout.',
    'Redescends en reculant d’abord les hanches, barre près du corps.',
  ], ['Dos rond : erreur la plus dangereuse.', 'Barre qui s’éloigne des jambes.']),
  'Pull-over': g(['dorsaux', 'pectoraux'], ['triceps'], [
    'Allongé en travers ou sur le banc, haltère tenue à deux mains au-dessus de la poitrine.',
    'Coudes légèrement fléchis, descends l’haltère derrière la tête en inspirant.',
    'Ramène-la au-dessus de la poitrine en expirant.',
  ], ['Descendre trop loin et forcer sur les épaules.', 'Plier les coudes en cours de mouvement.']),
  'Extensions lombaires': g(['lombaires'], ['fessiers', 'ischios'], [
    'Sur le banc à 45°, hanches au bord du coussin, mains croisées sur la poitrine.',
    'Descends le buste en gardant le dos droit.',
    'Remonte jusqu’à l’alignement jambes-buste, sans dépasser.',
  ], ['Cambrer fortement en haut.', 'Faire le mouvement trop vite.']),

  /* ------------------------------- Épaules ------------------------------- */
  'Développé militaire': g(['epaules'], ['triceps', 'trapezes', 'abdos'], [
    'Debout, barre sur le haut de la poitrine, prise un peu plus large que les épaules.',
    'Serre les abdos et les fessiers.',
    'Pousse la barre au-dessus de la tête en passant la tête légèrement en arrière.',
    'Redescends contrôlé jusqu’au haut de la poitrine.',
  ], ['Cambrer le bas du dos.', 'Pousser la barre devant soi au lieu de la verticale.']),
  'Développé épaules haltères': g(['epaules'], ['triceps', 'trapezes'], [
    'Assis, dos contre le dossier, haltères à hauteur des oreilles.',
    'Pousse vers le haut en expirant, sans entrechoquer les haltères.',
    'Redescends jusqu’à hauteur des oreilles.',
  ], ['Décoller le dos du dossier.', 'Descendre trop bas en forçant l’épaule.']),
  'Élévations latérales': g(['epaules'], ['trapezes'], [
    'Debout, haltères le long du corps, coudes légèrement fléchis.',
    'Monte les bras sur les côtés jusqu’à hauteur des épaules.',
    'Pense à « pousser vers les murs » plutôt que vers le haut.',
    'Redescends lentement.',
  ], ['Balancer le corps pour lancer les haltères.', 'Hausser les épaules (trapèzes au lieu des deltoïdes).']),
  'Élévations frontales': g(['epaules'], ['pectoraux'], [
    'Debout, haltères devant les cuisses.',
    'Monte un bras (ou les deux) devant toi jusqu’à hauteur des épaules.',
    'Redescends lentement sans élan.',
  ], ['Monter au-dessus de la tête.', 'Cambrer pour s’aider.']),
  'Oiseau': g(['epaules'], ['trapezes', 'dorsaux'], [
    'Buste penché presque parallèle au sol, dos plat, haltères sous la poitrine.',
    'Coudes légèrement fléchis, ouvre les bras sur les côtés.',
    'Serre l’arrière des épaules en haut, redescends lentement.',
  ], ['Se redresser pendant le mouvement.', 'Prendre trop lourd et tirer avec le dos.']),
  'Face pull': g(['epaules'], ['trapezes', 'dorsaux'], [
    'Poulie à hauteur du visage avec la corde.',
    'Tire la corde vers le front en écartant les mains.',
    'Coudes hauts, termine en rotation (mains au niveau des oreilles).',
    'Reviens contrôlé.',
  ], ['Coudes trop bas : ça devient un rowing.', 'Reculer le buste pour tirer.']),
  'Shrug': g(['trapezes'], ['avantbras'], [
    'Debout, haltères le long du corps.',
    'Monte les épaules vers les oreilles, tiens une seconde.',
    'Redescends lentement.',
  ], ['Rouler les épaules (inutile et à risque).', 'Plier les coudes.']),

  /* -------------------------------- Bras -------------------------------- */
  'Curl haltères': g(['biceps'], ['avantbras'], [
    'Debout, haltères le long du corps, paumes vers l’avant.',
    'Coudes collés au corps, monte les haltères en expirant.',
    'Serre les biceps en haut, redescends lentement jusqu’à bras tendus.',
  ], ['Balancer le buste.', 'Avancer les coudes en montant.']),
  'Curl barre': g(['biceps'], ['avantbras'], [
    'Debout, barre tenue paumes vers le haut, largeur d’épaules.',
    'Coudes fixes le long du corps, monte la barre en expirant.',
    'Redescends en contrôlant jusqu’à bras tendus.',
  ], ['Cambrer et donner de l’élan.', 'Demi-répétitions en bas.']),
  'Curl marteau': g(['biceps', 'avantbras'], [], [
    'Debout, haltères tenus comme des marteaux (paumes face à face).',
    'Coudes collés, monte les haltères vers les épaules.',
    'Redescends lentement.',
  ], ['Tourner les poignets pendant le mouvement.', 'Aller trop vite.']),
  'Curl pupitre': g(['biceps'], ['avantbras'], [
    'Assis, le dos des bras bien à plat sur le pupitre.',
    'Monte la barre ou les haltères en expirant.',
    'Redescends lentement sans verrouiller brutalement les coudes en bas.',
  ], ['Décoller les coudes du pupitre.', 'Laisser tomber la charge en bas.']),
  'Extensions triceps poulie': g(['triceps'], [], [
    'Face à la poulie haute, coudes collés au corps.',
    'Pousse la barre ou la corde vers le bas jusqu’à bras tendus.',
    'Remonte jusqu’à ~90° sans décoller les coudes.',
  ], ['Coudes qui s’écartent ou avancent.', 'Se pencher sur la charge.']),
  'Barre au front': g(['triceps'], [], [
    'Allongé, barre tenue au-dessus du visage, bras tendus.',
    'Plie les coudes pour amener la barre vers le front (ou derrière la tête).',
    'Tends les bras en expirant, coudes fixes.',
  ], ['Coudes qui s’ouvrent.', 'Charge trop lourde : risque pour les coudes.']),
  'Extension triceps haltère': g(['triceps'], [], [
    'Assis ou debout, haltère tenue à deux mains au-dessus de la tête.',
    'Descends l’haltère derrière la tête en pliant les coudes.',
    'Remonte en expirant, coudes pointés vers le plafond.',
  ], ['Coudes écartés.', 'Cambrer le dos.']),
  'Dips banc': g(['triceps'], ['pectoraux', 'epaules'], [
    'Mains au bord du banc derrière toi, jambes tendues ou fléchies.',
    'Descends en pliant les coudes jusqu’à ~90°, dos près du banc.',
    'Pousse pour remonter en expirant.',
  ], ['Descendre trop bas.', 'S’éloigner du banc (épaules en tension).']),

  /* ------------------------------- Jambes ------------------------------- */
  'Squats': g(['quadriceps', 'fessiers'], ['ischios', 'lombaires', 'abdos', 'adducteurs'], [
    'Barre sur les trapèzes, pieds largeur d’épaules, pointes légèrement ouvertes.',
    'Inspire, gaine-toi, descends en poussant les hanches en arrière et les genoux vers l’extérieur.',
    'Descends au moins cuisses parallèles au sol, dos droit.',
    'Remonte en poussant dans le sol, en expirant.',
  ], ['Genoux qui rentrent vers l’intérieur.', 'Talons qui décollent ou dos qui s’arrondit.']),
  'Front squat': g(['quadriceps'], ['fessiers', 'abdos', 'lombaires'], [
    'Barre sur l’avant des épaules, coudes hauts.',
    'Buste très droit, descends entre les talons.',
    'Remonte en gardant les coudes hauts.',
  ], ['Coudes qui tombent : la barre glisse.', 'Buste qui plonge en avant.']),
  'Squat goblet': g(['quadriceps', 'fessiers'], ['abdos', 'adducteurs'], [
    'Haltère tenue contre la poitrine à deux mains.',
    'Pieds un peu plus larges que les épaules.',
    'Descends entre les talons, coudes entre les genoux, buste droit.',
    'Remonte en poussant dans le sol.',
  ], ['Dos qui s’arrondit en bas.', 'Genoux qui rentrent.']),
  'Presse à cuisses': g(['quadriceps', 'fessiers'], ['ischios', 'adducteurs'], [
    'Dos et bassin bien collés au siège, pieds largeur de hanches sur la plateforme.',
    'Déverrouille et descends jusqu’à ~90° aux genoux.',
    'Pousse avec les talons sans verrouiller les genoux en haut.',
  ], ['Bassin qui décolle en bas (dos arrondi).', 'Genoux verrouillés brutalement.']),
  'Fentes': g(['quadriceps', 'fessiers'], ['ischios', 'adducteurs'], [
    'Debout, fais un grand pas en avant.',
    'Descends jusqu’à ce que le genou arrière frôle le sol.',
    'Genou avant au-dessus de la cheville, buste droit.',
    'Pousse sur le pied avant pour revenir, puis change de jambe.',
  ], ['Pas trop court : le genou part loin devant.', 'Buste penché en avant.']),
  'Squat bulgare': g(['quadriceps', 'fessiers'], ['ischios', 'adducteurs'], [
    'Pied arrière posé sur un banc, pied avant bien devant.',
    'Descends à la verticale jusqu’à cuisse avant parallèle au sol.',
    'Remonte en poussant dans le talon avant.',
  ], ['Pied avant trop proche du banc.', 'Perdre l’équilibre en allant trop vite.']),
  'Leg extension': g(['quadriceps'], [], [
    'Règle le dossier : genoux alignés avec l’axe de la machine.',
    'Tends les jambes en expirant, marque une pause en haut.',
    'Redescends lentement.',
  ], ['Donner de l’élan.', 'Décoller les fesses du siège.']),
  'Leg curl': g(['ischios'], ['mollets'], [
    'Règle la machine : genoux alignés avec l’axe, rouleau au-dessus des talons.',
    'Ramène les talons vers les fesses en expirant.',
    'Redescends lentement.',
  ], ['Décoller le bassin.', 'Mouvement trop rapide.']),
  'Soulevé de terre roumain': g(['ischios', 'fessiers'], ['lombaires', 'avantbras'], [
    'Debout, barre devant les cuisses, genoux légèrement fléchis.',
    'Pousse les hanches en arrière, la barre glisse le long des jambes.',
    'Descends jusqu’à l’étirement des ischios, dos plat.',
    'Remonte en poussant les hanches vers l’avant.',
  ], ['Dos rond.', 'Plier les genoux comme un squat.']),
  'Mollets debout': g(['mollets'], [], [
    'Avant des pieds sur une marche ou la machine, talons dans le vide.',
    'Monte sur la pointe des pieds le plus haut possible, tiens une seconde.',
    'Descends sous le niveau de la marche pour étirer.',
  ], ['Rebondir en bas.', 'Plier les genoux.']),
  'Squats poids du corps': g(['quadriceps', 'fessiers'], ['ischios', 'abdos'], [
    'Pieds largeur d’épaules, bras tendus devant pour l’équilibre.',
    'Descends en poussant les hanches en arrière, talons au sol.',
    'Remonte en expirant.',
  ], ['Genoux qui rentrent.', 'Amplitude trop courte.']),

  /* ------------------------------ Fessiers ------------------------------ */
  'Hip thrust': g(['fessiers'], ['ischios', 'quadriceps'], [
    'Haut du dos sur un banc, barre (avec protection) sur le pli des hanches.',
    'Pieds à plat, genoux à ~90° en haut du mouvement.',
    'Monte les hanches en serrant les fessiers, menton rentré.',
    'Redescends contrôlé.',
  ], ['Cambrer le bas du dos en haut.', 'Pieds trop loin (ischios au lieu des fessiers).']),
  'Pont fessier': g(['fessiers'], ['ischios', 'lombaires'], [
    'Allongé sur le dos, genoux fléchis, pieds à plat.',
    'Monte les hanches en serrant les fessiers jusqu’à l’alignement genoux-hanches-épaules.',
    'Tiens une seconde, redescends.',
  ], ['Pousser avec le bas du dos.', 'Écarter les genoux.']),
  'Abduction machine': g(['fessiers'], [], [
    'Assis, dos contre le dossier, genoux contre les coussins.',
    'Écarte les jambes en expirant.',
    'Reviens lentement sans laisser les charges se toucher.',
  ], ['Donner de l’élan.', 'Se pencher en avant.']),
  'Kickback poulie': g(['fessiers'], ['ischios'], [
    'Sangle à la cheville, face à la poulie basse, mains sur la machine.',
    'Pousse la jambe en arrière, genou légèrement fléchi.',
    'Serre le fessier en haut, reviens lentement.',
  ], ['Cambrer le dos pour monter plus haut.', 'Balancer la jambe.']),

  /* -------------------------------- Abdos -------------------------------- */
  'Crunchs': g(['abdos'], ['obliques'], [
    'Allongé, genoux fléchis, mains sur les tempes.',
    'Enroule le haut du dos en décollant les omoplates, en expirant.',
    'Redescends lentement.',
  ], ['Tirer sur la nuque avec les mains.', 'Remonter tout le buste (ce sont les fléchisseurs de hanche qui travaillent).']),
  'Gainage': g(['abdos'], ['obliques', 'epaules', 'lombaires'], [
    'Sur les avant-bras, coudes sous les épaules.',
    'Corps aligné de la tête aux talons, abdos et fessiers serrés.',
    'Respire calmement et tiens la position.',
  ], ['Bassin qui s’affaisse.', 'Fesses trop hautes.']),
  'Gainage latéral': g(['obliques'], ['abdos', 'epaules', 'fessiers'], [
    'Sur un avant-bras, coude sous l’épaule, pieds superposés.',
    'Monte les hanches pour aligner le corps.',
    'Tiens puis change de côté.',
  ], ['Hanches qui tombent.', 'Buste qui tourne vers le sol.']),
  'Relevés de jambes': g(['abdos'], ['obliques'], [
    'Suspendu à une barre ou allongé, jambes tendues.',
    'Monte les jambes en enroulant le bassin, en expirant.',
    'Redescends lentement sans te balancer.',
  ], ['Se balancer.', 'Cambrer le bas du dos (allongé).']),
  'Russian twist': g(['obliques'], ['abdos'], [
    'Assis, buste incliné en arrière, pieds au sol (ou décollés pour plus de difficulté).',
    'Tourne le buste d’un côté puis de l’autre, mains jointes ou avec un poids.',
    'Garde le dos droit.',
  ], ['Tourner seulement les bras.', 'Dos rond.']),
  'Roulette abdos': g(['abdos'], ['dorsaux', 'epaules', 'lombaires'], [
    'À genoux, mains sur la roulette sous les épaules.',
    'Avance lentement en gardant le dos plat et les abdos serrés.',
    'Reviens en contractant les abdos.',
  ], ['Creuser le dos en avançant.', 'Aller trop loin trop tôt.']),
  'Mountain climbers': g(['abdos'], ['quadriceps', 'epaules', 'obliques'], [
    'Position de pompe, bras tendus, corps gainé.',
    'Ramène un genou vers la poitrine puis l’autre, rapidement.',
    'Garde les hanches basses et stables.',
  ], ['Fesses en l’air.', 'Mains trop en avant des épaules.']),

  /* ------------------------------ Full body ------------------------------ */
  Burpees: g(['quadriceps', 'pectoraux'], ['fessiers', 'epaules', 'triceps', 'abdos', 'mollets'], [
    'Debout, descends en squat et pose les mains au sol.',
    'Saute les pieds en arrière en position de pompe (pompe optionnelle).',
    'Ramène les pieds vers les mains.',
    'Saute en l’air bras au-dessus de la tête.',
  ], ['Dos creusé en position de pompe.', 'Atterrir jambes tendues.']),
  'Jumping jacks': g(['mollets'], ['epaules', 'fessiers', 'adducteurs'], [
    'Debout, bras le long du corps.',
    'Saute en écartant les jambes et en montant les bras au-dessus de la tête.',
    'Reviens à la position de départ en sautant.',
  ], ['Atterrir sur les talons.', 'Rythme irrégulier.']),
  'Kettlebell swing': g(['fessiers', 'ischios'], ['lombaires', 'epaules', 'abdos', 'avantbras'], [
    'Pieds un peu plus larges que les épaules, kettlebell à deux mains.',
    'Hanches en arrière, la kettlebell passe entre les jambes, dos plat.',
    'Pousse les hanches vers l’avant d’un coup sec : la kettlebell monte à hauteur de poitrine.',
    'Laisse-la redescendre et enchaîne.',
  ], ['Lever avec les bras au lieu des hanches.', 'Faire un squat au lieu d’une charnière de hanche.']),
  Thruster: g(['quadriceps', 'epaules'], ['fessiers', 'triceps', 'abdos'], [
    'Barre sur l’avant des épaules, comme un front squat.',
    'Descends en squat.',
    'En remontant, utilise l’élan pour pousser la barre au-dessus de la tête.',
  ], ['Pousser avec les bras avant d’être remonté.', 'Cambrer en fin de mouvement.']),
  'Battle ropes': g(['epaules'], ['avantbras', 'abdos', 'biceps', 'triceps'], [
    'Pieds largeur d’épaules, genoux fléchis, une corde dans chaque main.',
    'Fais onduler les cordes en alternant les bras rapidement.',
    'Garde le buste gainé et respire.',
  ], ['Se tenir jambes tendues.', 'Mouvements trop petits.']),
  'Corde à sauter': g(['mollets'], ['epaules', 'avantbras', 'quadriceps'], [
    'Coudes près du corps, ce sont les poignets qui font tourner la corde.',
    'Petits sauts sur l’avant des pieds.',
    'Garde un rythme régulier.',
  ], ['Sauter trop haut.', 'Faire tourner la corde avec les bras.']),
  Rameur: g(['dorsaux', 'quadriceps'], ['ischios', 'biceps', 'lombaires', 'fessiers'], [
    'Pousse d’abord avec les jambes.',
    'Puis bascule le buste légèrement en arrière.',
    'Tire enfin la poignée vers le bas de la poitrine.',
    'Retour dans l’ordre inverse : bras, buste, jambes.',
  ], ['Tirer avec les bras en premier.', 'Dos rond.']),

  /* ------------------------------- CrossFit ------------------------------- */
  'Power clean': g(['fessiers', 'ischios', 'trapezes'], ['quadriceps', 'lombaires', 'epaules', 'avantbras'], [
    'Pieds largeur de hanches, barre contre les tibias, dos plat, épaules au-dessus de la barre.',
    'Pousse dans le sol et garde la barre près des jambes.',
    'Arrivé à mi-cuisses, étends d’un coup hanches, genoux et chevilles.',
    'Passe les coudes vite sous la barre et reçois-la sur les épaules, genoux fléchis.',
  ], ['Tirer avec les bras avant l’extension des hanches.', 'Barre qui s’éloigne du corps.', 'Charger avant de maîtriser le geste à vide.']),
  'Clean & jerk': g(['quadriceps', 'fessiers', 'epaules'], ['ischios', 'trapezes', 'triceps', 'lombaires', 'abdos'], [
    'Amène la barre du sol aux épaules (clean), coudes hauts.',
    'Redresse-toi complètement et reprends ton souffle.',
    'Fléchis un peu les genoux, buste droit, puis pousse fort dans le sol.',
    'Glisse sous la barre et reçois-la bras tendus, puis redresse-toi.',
  ], ['Enchaîner le jeté sans être stable.', 'Pencher le buste en avant pendant la flexion.', 'Recevoir la barre bras fléchis.']),
  'Power snatch': g(['fessiers', 'ischios', 'epaules'], ['trapezes', 'quadriceps', 'lombaires', 'abdos'], [
    'Prise très large, dos plat, barre contre les tibias.',
    'Monte la barre le long des jambes sans accélérer trop tôt.',
    'Aux hanches, étends-toi d’un coup sec et hausse les épaules.',
    'Passe sous la barre et reçois-la bras tendus au-dessus de la tête, genoux fléchis.',
  ], ['Faire tourner la barre loin du corps.', 'Finir en poussant avec les bras.', 'Dos rond au départ.']),
  'Push press': g(['epaules'], ['triceps', 'quadriceps', 'fessiers', 'abdos'], [
    'Barre sur l’avant des épaules, coudes légèrement devant.',
    'Fléchis un peu les genoux, buste vertical.',
    'Pousse fort dans le sol, puis finis avec les bras.',
    'Bras tendus au-dessus de la tête, puis ramène la barre aux épaules en amortissant.',
  ], ['Pencher le buste pendant la flexion.', 'Pousser avec les bras avant les jambes.', 'Cambrer en haut.']),
  'Push jerk': g(['epaules', 'quadriceps'], ['triceps', 'fessiers', 'mollets', 'abdos'], [
    'Barre sur les épaules, pieds largeur de hanches.',
    'Petite flexion, buste vertical, puis extension explosive des jambes.',
    'Refléchis aussitôt les genoux pour passer sous la barre, bras tendus.',
    'Redresse-toi, barre stable au-dessus de la tête.',
  ], ['Oublier la deuxième flexion (cela devient un push press).', 'Barre reçue devant la tête.']),
  'Overhead squat': g(['quadriceps', 'epaules'], ['fessiers', 'abdos', 'trapezes', 'lombaires'], [
    'Barre au-dessus de la tête, prise large, bras verrouillés.',
    'Pieds largeur d’épaules, pousse activement la barre vers le haut.',
    'Descends en squat, buste le plus droit possible, barre au-dessus du milieu des pieds.',
    'Remonte sans relâcher les épaules. Apprends-le avec un bâton.',
  ], ['Barre qui part vers l’avant.', 'Coudes qui se plient.', 'Talons qui décollent.']),
  'Sumo deadlift high pull': g(['fessiers', 'trapezes'], ['ischios', 'epaules', 'quadriceps', 'lombaires'], [
    'Pieds larges, pointes ouvertes, kettlebell entre les pieds, dos plat.',
    'Pousse dans le sol pour étendre hanches et genoux.',
    'Une fois debout, hausse les épaules et tire vers le haut de la poitrine, coudes au-dessus des mains.',
    'Redescends dans l’ordre inverse : bras, puis hanches.',
  ], ['Tirer avec les bras trop tôt.', 'Dos rond en bas.', 'Monter les coudes trop haut si l’épaule est sensible.']),
  'Kettlebell snatch': g(['fessiers', 'ischios', 'epaules'], ['lombaires', 'trapezes', 'avantbras', 'abdos'], [
    'Kettlebell dans une main, fais-la passer entre les jambes, dos plat.',
    'Pousse les hanches vers l’avant et laisse-la monter près du corps.',
    'À hauteur de tête, passe la main à travers la poignée.',
    'Termine bras tendu, puis redescends en contrôlant.',
  ], ['Laisser la kettlebell taper l’avant-bras.', 'Tirer avec le bras au lieu des hanches.']),
  'Turkish get-up': g(['epaules', 'abdos'], ['fessiers', 'obliques', 'quadriceps', 'triceps'], [
    'Allongé, kettlebell bras tendu, genou du même côté plié.',
    'Monte sur le coude opposé, puis sur la main, les yeux sur la kettlebell.',
    'Lève les hanches et ramène la jambe tendue sous toi, genou au sol.',
    'Lève-toi en fente, puis refais le chemin inverse lentement.',
  ], ['Plier le bras qui porte la charge.', 'Aller trop vite.', 'Commencer lourd : apprends-le sans charge.']),
  'Wall ball': g(['quadriceps', 'epaules'], ['fessiers', 'triceps', 'abdos'], [
    'Face au mur, à une longueur de bras, ballon contre la poitrine.',
    'Descends en squat complet, buste droit.',
    'Remonte vite et lance le ballon vers la cible avec l’élan des jambes.',
    'Rattrape-le en amortissant et enchaîne le squat suivant.',
  ], ['Lancer seulement avec les bras.', 'Se tenir trop loin du mur.', 'Baisser les bras et le ballon entre les répétitions.']),
  'Medicine-ball slam': g(['abdos', 'dorsaux'], ['epaules', 'fessiers', 'obliques'], [
    'Debout, ballon à deux mains, pieds largeur d’épaules.',
    'Monte le ballon au-dessus de la tête en te grandissant.',
    'Projette-le au sol devant toi de toutes tes forces, en fléchissant les hanches.',
    'Ramasse-le dos plat et recommence.',
  ], ['Ramasser le ballon dos rond.', 'Utiliser un ballon qui rebondit vers le visage.']),
  'Box jump': g(['quadriceps', 'fessiers'], ['mollets', 'ischios', 'abdos'], [
    'Face à la box, pieds largeur de hanches.',
    'Fléchis hanches et genoux, bras en arrière.',
    'Saute et pose les deux pieds à plat sur la box, en amortissant.',
    'Tends les hanches en haut, puis redescends une jambe après l’autre.',
  ], ['Box trop haute : tibias en danger.', 'Atterrir genoux rentrés.', 'Redescendre en sautant quand la fatigue arrive.']),
  'Farmer’s walk': g(['avantbras', 'trapezes'], ['abdos', 'obliques', 'fessiers', 'mollets'], [
    'Une charge lourde dans chaque main, ramassée dos plat.',
    'Épaules basses, poitrine ouverte, abdos serrés.',
    'Marche à petits pas rapides et réguliers.',
    'Repose les charges en pliant les genoux.',
  ], ['Se pencher d’un côté ou en avant.', 'Arrondir le dos pour poser les charges.']),
  'Sled push': g(['quadriceps', 'fessiers'], ['mollets', 'ischios', 'epaules', 'abdos'], [
    'Mains sur les montants, bras tendus ou fléchis, corps incliné.',
    'Dos plat et abdos serrés.',
    'Pousse par petits pas puissants, sur l’avant des pieds.',
    'Garde une vitesse constante jusqu’au bout.',
  ], ['Dos rond.', 'Faire de trop grands pas.', 'Trop charger et s’arrêter à chaque pas.']),
  'Double unders': g(['mollets'], ['avantbras', 'epaules', 'quadriceps', 'abdos'], [
    'Coudes près du corps, mains légèrement devant les hanches.',
    'Saute un peu plus haut qu’en corde simple, corps droit.',
    'Accélère les poignets : la corde passe deux fois sous les pieds à chaque saut.',
    'Commence par un double pour trois sauts simples.',
  ], ['Ramener les talons aux fesses.', 'Tourner la corde avec les bras.']),
  'Assault bike': g(['quadriceps', 'fessiers'], ['epaules', 'dorsaux', 'ischios', 'mollets'], [
    'Règle la selle à hauteur de hanche.',
    'Pousse et tire les poignées en même temps que tu pédales.',
    'Garde le buste gainé, respire régulièrement.',
    'Pour des intervalles, pars à un rythme que tu peux tenir.',
  ], ['Partir à fond dès les premières secondes.', 'Selle trop basse : genoux trop pliés.']),
  SkiErg: g(['dorsaux', 'abdos'], ['triceps', 'epaules', 'fessiers', 'lombaires'], [
    'Debout face à la machine, bras levés, poignées en main.',
    'Tire vers le bas en serrant les abdos et en fléchissant les hanches.',
    'Finis le geste mains près des cuisses.',
    'Remonte en te grandissant, bras vers le haut.',
  ], ['Tirer uniquement avec les bras.', 'Faire un squat à chaque tirage.']),
  'Muscle-up': g(['dorsaux', 'pectoraux', 'triceps'], ['biceps', 'epaules', 'abdos', 'avantbras'], [
    'Suspendu, bras tendus, abdos et fessiers serrés.',
    'Tire fort en amenant la poitrine vers les anneaux ou la barre.',
    'Bascule vite les épaules au-dessus des mains.',
    'Pousse comme sur un dip jusqu’à bras tendus.',
  ], ['Tenter le mouvement sans tractions et dips solides.', 'Passer un bras après l’autre.']),
  'Montée de corde': g(['dorsaux', 'biceps'], ['avantbras', 'abdos', 'quadriceps'], [
    'Attrape la corde bras tendus, le plus haut possible.',
    'Monte les genoux et bloque la corde entre les pieds.',
    'Pousse sur les jambes et avance les mains.',
    'Redescends main après main, sans glisser.',
  ], ['Monter seulement avec les bras.', 'Glisser à la descente (brûlures).', 'Ne pas prévoir de tapis au sol.']),
  'Ring dips': g(['pectoraux', 'triceps'], ['epaules', 'abdos'], [
    'Bras tendus sur les anneaux, tenus près du corps.',
    'Descends lentement, buste légèrement penché, coudes vers l’arrière.',
    'Descends jusqu’à avoir les bras parallèles au sol si l’épaule le permet.',
    'Remonte et tourne légèrement les anneaux vers l’extérieur.',
  ], ['Laisser les anneaux s’écarter.', 'Descendre trop bas d’un coup.']),
  'Handstand push-up': g(['epaules'], ['triceps', 'trapezes', 'abdos', 'pectoraux'], [
    'En équilibre contre un mur, mains un peu plus larges que les épaules.',
    'Serre abdos et fessiers, corps droit.',
    'Descends lentement la tête vers un tapis posé au sol.',
    'Pousse jusqu’à bras tendus. Plus facile : pieds sur une box.',
  ], ['Tomber sur la tête au lieu de contrôler la descente.', 'Cambrer le dos.']),
  'Pistol squat': g(['quadriceps', 'fessiers'], ['ischios', 'abdos', 'mollets', 'adducteurs'], [
    'Debout sur une jambe, l’autre tendue devant toi, bras en avant.',
    'Descends lentement en gardant le talon au sol.',
    'Remonte en poussant dans tout le pied.',
    'Plus facile : tiens-toi à un support ou descends sur une box.',
  ], ['Genou qui rentre vers l’intérieur.', 'Talon qui décolle.', 'Se laisser tomber en bas.']),
  'Fentes marchées': g(['quadriceps', 'fessiers'], ['ischios', 'adducteurs', 'abdos'], [
    'Debout, buste droit, fais un grand pas en avant.',
    'Descends jusqu’à ce que le genou arrière frôle le sol.',
    'Pousse sur le talon avant et enchaîne avec l’autre jambe.',
    'Avance en ligne, les pieds écartés de la largeur des hanches.',
  ], ['Pas trop courts : genou avant très en avant.', 'Pencher le buste.']),
  'Toes-to-bar': g(['abdos'], ['obliques', 'dorsaux', 'avantbras', 'quadriceps'], [
    'Suspendu à la barre, bras tendus, épaules actives.',
    'Serre les abdos et monte les pieds jusqu’à toucher la barre.',
    'Redescends en contrôlant, sans te balancer.',
    'Plus facile : monte les genoux vers la poitrine.',
  ], ['Se laisser balancer.', 'Relâcher complètement les épaules.']),
  'Sit-ups': g(['abdos'], ['obliques', 'quadriceps'], [
    'Allongé sur le dos, genoux pliés, pieds au sol.',
    'Enroule le buste en serrant les abdos.',
    'Monte jusqu’à être assis, poitrine ouverte.',
    'Redescends en déroulant le dos, sans te laisser tomber.',
  ], ['Tirer sur la nuque.', 'Prendre de l’élan avec les bras.']),
  'V-ups': g(['abdos'], ['obliques', 'quadriceps'], [
    'Allongé, bras tendus derrière la tête, jambes tendues.',
    'Monte en même temps le buste et les jambes.',
    'Touche tes pieds ou tes tibias au-dessus des hanches.',
    'Redescends lentement, bas du dos contrôlé. Plus facile : genoux pliés.',
  ], ['Cambrer en bas.', 'Monter les jambes puis le buste.']),
};

/** Muscles d'un exercice libre (hors bibliothèque) : déduits de son groupe. */
export const GROUP_MUSCLES: Record<string, Muscle[]> = {
  Pectoraux: ['pectoraux'],
  Dos: ['dorsaux'],
  Épaules: ['epaules'],
  Bras: ['biceps', 'triceps'],
  Jambes: ['quadriceps', 'ischios'],
  Fessiers: ['fessiers'],
  Abdos: ['abdos'],
  'Full body': ['quadriceps', 'epaules', 'abdos'],
};
