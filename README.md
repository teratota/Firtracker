# FitTracker

Application Android **100 % hors-ligne** de suivi d'entraînement et de nutrition.
React Native 0.88 + Expo SDK 58 (TypeScript, Node.js 26 LTS) · SQLite local (`expo-sqlite`, WAL + clés étrangères).

## Fonctionnalités

| Onglet | Contenu |
| --- | --- |
| 🏠 Aujourd'hui | Date du jour, **pas du jour + 7 derniers jours (Health Connect)**, barres de progression Calories / Protéines / Glucides / Lipides, séances du jour (rafraîchi à chaque changement d'onglet) |
| 🏋️ Entraînement | Bibliothèque de 88 exercices (musculation et CrossFit, filtre dédié) avec dépense calorique estimée, activités Samsung Health synchronisées (30 j), minuteur de repos 60/90/120 s, routines en 1 clic, saisie de séance (séries dynamiques Reps / Poids / Dist / Min), sauvegarde en routine, historique |
| 🥗 Nutrition | **Analyse de plat par photo** (reconnaissance sur le téléphone), **scan d'étiquette nutritionnelle**, « Mes aliments », **base Ciqual 2025 (3 484 aliments)**, composition de plats avec détail des nutriments, plats enregistrés, favoris en 1 clic, ajout personnalisé par repas, journal du jour avec suppression |
| 🍽 Repas | **Planning de la semaine** (plats enregistrés, aliments, repas libres, portions, kcal/jour), **partage du menu**, copie de la semaine précédente, génération de la liste de courses ; liste de courses classée par rayon (via Ciqual), ajout des ingrédients d'un plat, cases à cocher, **partage** (WhatsApp, SMS, mail…) |
| ⚙️ Réglages | **Apparence** : mode Sombre / Noir AMOLED / Clair, 9 couleurs d'accent avec aperçu, animation de démarrage (mascotte Hali) ; Objectifs journaliers (dont pas), accès Health Connect, export du fichier brut `fittracker.db` et export JSON complet |

### Nouveautés

- **Suggestion de charge** : sous chaque exercice, « la dernière fois : 3×8 à 60 kg » et la charge ou les reps à viser (double progression), bouton *Appliquer*.
- **Objectif calorique adaptatif** (écran Poids) : dépense réelle calculée à partir des repas saisis et de la tendance du poids, objectif conseillé, réajustement automatique hebdomadaire en option (±250 kcal max).
- **Programmes** sur 6 à 12 semaines (Full body, Haut/Bas, PPL, haltères, poids du corps, triathlon S + haut du corps) avec semaine de décharge ; la séance du jour se charge en 1 clic dans Séances.
- **Forme du jour** : FC repos et VFC (Health Connect, ou FC repos estimée pendant la nuit) comparées à ta moyenne, ajoutées à l'indice de récupération.
- **Rappels** (Réglages → Rappels) : pesée, séance les jours choisis, repas non noté, photo de progression.
- **Bilan de la semaine** en image PNG à partager (accueil).
- **Compléments et médicaments** : prises du jour à cocher sur l'accueil, séries, rappels.
- **Profils** (Réglages → Profils) : une base par personne ; Health Connect et la montre restent sur le profil principal.
- **Minuteur d'intervalles** (Séances) : Tabata, EMOM, AMRAP, circuit, avec annonces vocales.
- **Calculateur de disques** sous chaque exercice à la barre (barre et disques réglables).
- **Micronutriments** (Nutrition) : fibres, fer, calcium, magnésium, potassium, vitamines C/D/B12 et sel sur 7 jours, avec les manques.
- **Journal des douleurs** (Séances → Douleurs) : les exercices qui sollicitent la zone sont écartés du générateur et signalés.
- **Widget « Séance du jour »** : prochaine séance du programme et forme du jour.
- **Saisie vocale des repas** (Nutrition → Dire mon repas) : « 150 g de riz et une pomme » → aliments Ciqual.
- **Défi de la semaine** entre profils (Profils → Défi).
- **Analyse de technique** (Séances → Analyse de technique, et bouton « Filmer ma série » dans la séance guidée) : filme une série de profil (développé militaire / push press, squat, soulevé de terre, développé couché, tractions, hip thrust, curl biceps, pompes) ; squelette superposé image par image, trajectoire et vitesse de barre (m/s), phases, score /100 par répétition, contrôles chiffrés et conseil. **En direct** (bouton « Analyse en direct » dans la séance guidée) : caméra avec squelette complet superposé (33 points, dès la préparation), compteur de répétitions, score et conseil à la voix après chaque répétition, commandes vocales (« go », « pause », « reprends », « stop »), puis relecture de la série. De face, chaque côté est analysé séparément (bras gauche / droit) ; de profil, le côté tourné vers la caméra. Détection de pose ML Kit sur le téléphone, hors-ligne (module `modules/pose-analysis`, vue caméra CameraX).
- **Mode détente** (Séances → Mode détente, et Sommeil → Méditation d'endormissement) : séances guidées à la voix, plein écran sombre avec un cercle qui respire, vibrations douces à chaque phase, historique et série de jours (`src/meditation/`). La voix ne laisse jamais plus de 15 s de silence (30 s pour l’endormissement) grâce à des relances douces ; voix **naturelle pré-enregistrée** par défaut : toutes les phrases (230, ~3,4 Mo en Ogg/Opus dans `assets/meditation/`) sont générées à l’avance avec une voix d'homme grave et posée (VoxCPM2, timbre de synthèse original, chaque piste vérifiée par transcription) par `scripts/generate-meditation-audio.py`, jouées hors ligne avec `expo-audio`, et la chronologie utilise leur durée réelle ; **ambiance sonore** au choix sous la voix (vagues, pluie douce, nappe, ou aucune ; volume doux ou moyen), boucles de 60 s synthétisées par `scripts/generate-ambiences.py` (~0,7 Mo) ; option « Voix du téléphone » (choix de la voix française et du débit). Après avoir modifié un texte : `node --experimental-strip-types --import ./scripts/ts-resolve.mjs scripts/meditation-phrases.ts > /tmp/phrases.json` puis relancer le script de génération (le test vérifie qu’aucune phrase ne manque). **Méditation** : cohérence cardiaque, respiration carrée, 4-7-8, scan corporel, pleine conscience, endormissement, récupération après séance. **Sophrologie** : relaxation et lieu ressource, relaxation dynamique (pompage des épaules, hérisson, moulin), anti-stress express, préparation mentale. **Yoga** (matin, récupération) et **Pilates** (sangle abdominale, dos et posture) : postures minutées, côté droit puis gauche, nom sanskrit, rappel à mi-tenue ; l'enchaînement est refait en 2 ou 3 tours pour les séances longues. Test : `node --experimental-strip-types --import ./scripts/ts-resolve.mjs scripts/test-meditation.ts`.

Astuces : appui long sur une routine ou une séance de l'historique pour la supprimer.

## Arborescence

```
.
├── App.tsx                      # Navigation par onglets + initialisation SQLite
├── index.ts                     # Point d'entrée Expo
├── app.json                     # Config Expo (package com.fittracker.app)
├── eas.json                     # Profils EAS (preview = APK)
├── assets/                      # Icônes
├── .github/workflows/build-apk.yml
└── src/
    ├── db/database.ts           # Service SQLite typé (schéma, seed, requêtes, export)
    ├── screens/                 # Dashboard, Workouts, Nutrition, Settings
    ├── components/              # UI, minuteur, carte de séance
    ├── utils/format.ts          # Dates FR, parsing des nombres
    ├── theme.ts
    └── types.ts
```

## Obtenir l'APK

### Option 1 — GitHub Actions (automatique)
Chaque `push` sur `main` (ou un lancement manuel via **Actions → Build Android APK → Run workflow**) compile l'APK.
Téléchargement : onglet **Actions** → dernier run → section **Artifacts** → `FitTracker-APK` (zip contenant `FitTracker.apk`, version arm64 pour les téléphones Android récents). L'artefact `FitTracker-APK-emulateur` (x86_64) ne sert qu'aux captures d'écran sur émulateur.

L'APK est signé avec la clé de debug standard d'Expo : les nouvelles versions s'installent par-dessus l'ancienne sans perte de données.
Il faut autoriser « Installer des applis inconnues » pour le navigateur ou le gestionnaire de fichiers.

### Option 2 — EAS Build (cloud Expo)
```bash
npm install
npx eas-cli login
npx eas-cli build -p android --profile preview
```

### Développement local
```bash
npm install
npx expo run:android   # nécessite Android Studio / SDK
```

## Pas et activités (Health Connect)
Les pas sont lus dans **Health Connect** : Samsung Health (Galaxy Watch), Fitbit, Mi Fitness, Garmin… y envoient
les pas de la montre et du téléphone, donc le total de la journée est disponible même quand FitTracker est fermé.

1. Android 14+ : Health Connect est intégré. Android 13 et moins : installer l'appli Health Connect (Play Store).
2. Samsung Health → Paramètres → Health Connect → autoriser l'écriture des **Pas**, **Activités**, **Distance**,
   **Calories** et **Fréquence cardiaque**.
3. FitTracker → **Autoriser l'accès** (onglet Aujourd'hui, Entraînement ou Réglages).

Les séances (course, marche, vélo, musculation…) des 30 derniers jours sont importées avec durée, distance,
calories, FC moyenne/max et allure. Elles apparaissent dans l'accueil (jour) et l'onglet Entraînement.
Les valeurs lues sont gardées dans les tables `daily_steps` et `health_activities` (incluses dans les exports).

## Base d'aliments et analyse de plats
- **Ciqual 2025** (Anses, open data) intégrée hors-ligne : `src/data/ciqual.json`, généré par
  `scripts/ciqual_build.py` (énergie, protéines, glucides, sucres, lipides, AG saturés, fibres, sel, cholestérol,
  calcium, fer, magnésium, potassium, vitamines C, D, B12 pour 100 g). Source : *Anses. 2025. Table de composition
  nutritionnelle des aliments Ciqual. https://ciqual.anses.fr/*
- **Reconnaissance photo** : modèle open source Google AIY `vision/classifier/food_V1` (MobileNet, 2 023 plats,
  licence Apache 2.0) exécuté sur le téléphone avec `react-native-fast-tflite`. Le modèle (≈ 21 Mo) est téléchargé
  pendant la compilation par `scripts/download-food-model.sh` (non versionné). Le plat reconnu propose des aliments
  Ciqual proches ; on ajuste les ingrédients et les grammes, l'appli calcule le détail nutritionnel.
- La reconnaissance est indicative (modèle entraîné surtout sur des plats nord-américains) : la composition reste à
  vérifier.

## Scanner d'étiquette nutritionnelle
Onglet Nutrition → **Étiquette** : photo du tableau « Valeurs nutritionnelles », lecture du texte sur le téléphone
(Google ML Kit, modèle latin intégré, hors-ligne) via le module natif local `modules/label-ocr`, puis
`src/nutrition/labelParser.ts` reconstitue les lignes (redressées selon l'inclinaison du texte), repère la colonne
« 100 g » et la portion. Les valeurs restent modifiables avant l'ajout au journal ou l'enregistrement dans
« Mes aliments ». Test : `node --experimental-strip-types scripts/test-label-parser.ts` (Node ≥ 22).

## Calories dépensées (musculation)
Estimation : `kcal = MET × poids (kg) × durée (h)`, MET du **2024 Adult Compendium of Physical Activities**
(https://pacompendium.com). Durée d'une série = reps × tempo de l'exercice + repos entre séries (réglable, 90 s par
défaut), car les MET du Compendium incluent la récupération. Course/marche/vélo hors bibliothèque : ≈ 1 / 0,5 / 0,3
kcal par kg et par km. Ce sont des estimations (±20-30 %), pas des mesures.

## Scanner de codes-barres
- Lecture des EAN-13 / EAN-8 / UPC avec `expo-camera` (ML Kit sur Android), clé de contrôle vérifiée ;
  saisie manuelle possible.
- Fiche produit via **Open Food Facts** (`src/nutrition/openFoodFacts.ts`) : seule fonction qui nécessite Internet ;
  chaque produit scanné est gardé en base (`scanned_products`) et reste consultable hors-ligne.
- **Allergènes** (`src/nutrition/allergens.ts`) : en haut de la fiche et dans les résultats de recherche, allergènes
  contenus et traces possibles, en français. « Non renseigné » est distingué de « aucun déclaré ».
  Test : `node --experimental-strip-types --import ./scripts/ts-resolve.mjs scripts/test-allergens.ts`.
- **Note santé /100** (`src/nutrition/healthScore.ts`) : 60 pts nutrition (points du Nutri-Score, recalculés si
  absents), 30 pts additifs (liste des additifs controversés, un additif « à éviter » plafonne à 49), 10 pts bio.
  Défauts / qualités selon les seuils « feux tricolores ». Test : `node --experimental-strip-types scripts/test-health-score.ts`.
- **Alternatives** (`src/nutrition/alternatives.ts`) : pour une note < 50, recherche Open Food Facts des produits
  populaires en France de la même catégorie (la plus précise, puis la parente), notés avec le même calcul ;
  on garde ceux qui font au moins +15 points (et ≥ 50). Un appui ouvre leur fiche.
- **Recherche par nom** (pas de code-barres) : même champ que la saisie du code, via la recherche Open Food Facts
  (produits vendus en France, triés par popularité ou par note).
- Depuis la fiche : ajout au journal (quantité, repas), à Mes aliments ou à la liste de courses ; produit inconnu →
  photo de l'étiquette.

## Coach IA (Gemini ou Claude)
- Par défaut **Gemini** (`src/ai/gemini.ts`) avec la clé gratuite Google AI Studio : choix automatique du
  modèle Flash le plus récent disponible pour la clé (liste des modèles), repli sur le suivant si un modèle
  n'existe pas ou n'a pas de quota gratuit ; schéma d'outil converti au format OpenAPI de Gemini.
- `src/ai/llm.ts` aiguille vers Gemini ou Claude selon le choix fait dans le coach.
- `src/ai/claude.ts` : appel direct à l'API Messages (`anthropic-version: 2026-10-21`) avec la clé de l'utilisateur,
  stockée chiffrée (`expo-secure-store`). Modèles : Sonnet 5.5 (défaut), Haiku 5.5, Opus 5.5.
- `src/ai/coach.ts` : contexte (séances, activités de la montre, pas, alimentation des 7 derniers jours) ;
  séance et programme de la semaine via un outil imposé (`tool_choice`) dont le schéma limite les exercices à la bibliothèque.
- `CoachSheet.tsx` : « Créer une séance », « Ma semaine » (programme gardé sur le téléphone, séances cochées),
  « Discuter ». Une séance proposée se charge dans le formulaire ou démarre directement le mode guidé.

## Sauvegarde et restauration
- Réglages → **Sauvegarde** : un fichier JSON complet (toutes les tables, réglages `fittracker.*`, photos de progression ;
  jamais les clés d'IA), partageable vers Drive / mail ; **restauration** depuis un fichier (`src/backup/backup.ts`).
- **Sauvegarde automatique hebdomadaire** dans un dossier choisi (Storage Access Framework), 6 dernières gardées.

## Poids, mensurations, photos
- Écran Poids (tuile de l'accueil) : pesées manuelles ou balance connectée (Health Connect `Weight`, `BodyFat`),
  **tendance lissée** (moyenne exponentielle), rythme en kg/semaine, date estimée pour l'objectif,
  **ajustement des calories** d'après la tendance réelle (1 kg ≈ 7 700 kcal), mensurations, photos avant/après.

## Records et progression
- Records par exercice (charge max estimée sur 1 rép., formule d'Epley), plus lourde série, distances et allures ;
  fête de la mascotte quand un record tombe ; courbe par exercice ; séries par muscle et par semaine (repère 10–20).

## Hydratation, motivation
- Compteur d'eau (objectif 35 ml/kg + 500 ml par heure d'entraînement, eau de Samsung Health incluse), rappels.
- Série de jours actifs, 26 badges, 3 défis par semaine adaptés à ton niveau, mascottes débloquées une par badge.

## Mon matériel (maison)
- Séances → **Matériel** : inventaire coché (haltères, barre, kettlebell avec charge max ; bancs, rack, barre de traction,
  élastiques, TRX, cardio…). Le générateur « 🏠 Mon matériel » ne garde que les exercices faisables
  (`src/data/homeGym.ts`, alternatives par exercice) et plafonne les charges ; le coach IA reçoit l'inventaire.

## Appli Galaxy Watch (Wear OS)
- Projet Kotlin / Compose for Wear OS dans `wear/`, compilé par la CI (artefact « FitTracker-Montre-APK »), même
  identifiant `com.fittracker.app` et même clé que l'APK du téléphone (obligatoire pour le Data Layer).
- Liaison Bluetooth via le **Data Layer** : le téléphone publie `/state` (pas, kcal restantes, eau, temps de repos,
  séance en préparation + routines) avec le module natif `modules/wear-link` ; la montre envoie des événements
  `/event/…` (verre d'eau) reçus par un `WearableListenerService`, même appli fermée (`src/wear/wearSync.ts`).
- Montre : +1 verre d'eau, minuteur de repos avec vibrations, séances prêtes. Installation : mode développeur +
  débogage sans fil, puis Bugjaeger / Wear Installer.

## Widget, sortie GPS, coach IA, jeûne, mobilité
- **Widget Android** (`react-native-android-widget`) : pas, kcal restantes, sommeil, eau, série, bouton Scanner (`fittracker://scan`).
- **Sortie GPS en direct** (`expo-location` + `expo-task-manager`, service de premier plan) : écran éteint, allure,
  annonces vocales au km (`expo-speech`), suivi d'une sortie planifiée, enregistrement en séance, export GPX.
- **Bilan de la semaine** et **recettes** (calories restantes ou contenu du frigo) par le coach IA (`src/ai/insights.ts`).
- **Jeûne intermittent** (minuteur, notification de fin, historique) ; **échauffement et étirements guidés** chronométrés.

## Suivi du sommeil
- Nuits lues dans **Health Connect** (`SleepSession` publié par Samsung Health / Galaxy Watch) avec les phases
  éveil, léger, profond et paradoxal, copiées en base (`sleep_nights`) pour l'historique hors-ligne ; saisie manuelle possible.
- **Score /100** : durée vs objectif, part de profond + paradoxal, continuité, régularité (sans phases : durée + régularité).
- Tuile **Sommeil** sur l'accueil ; écran détaillé (`src/screens/SleepScreen.tsx`) : hypnogramme, historique 7/30 j,
  moyenne, **dette de sommeil**, **régularité** des couchers, objectif et heure de réveil → coucher conseillé,
  **rappel du coucher** (notification locale `expo-notifications`), siestes comptées à part.
- **Indice de récupération** (sommeil 60 %, dette 15 %, charge d'entraînement des 2 jours précédents 25 %) ; le **coach IA**
  le reçoit dans son contexte pour adapter les séances.
- **Journal du soir** (café, alcool, écrans, stress, dîner tardif) et **corrélations** automatiques avec le score
  (jours d'entraînement, dîners copieux > 900 kcal…).
- La mascotte bâille après une nuit courte, se réjouit après une bonne nuit et passe en mode « dodo » à l'heure du coucher.

## Sorties course & vélo (tracé sur carte)
- Onglet **Séances → Planifier une sortie** : on touche la carte pour poser le départ puis chaque étape ;
  le tracé suit les chemins (profil à pied ou vélo) ou en ligne droite. Outils : ma position, annuler, boucler
  vers le départ, inverser, effacer. Distance, durée estimée (allure / vitesse réglable) et kcal approximatives.
- Carte : MapLibre GL JS dans une WebView (`src/routes/mapHtml.ts`), fond **OpenFreeMap** (données © OpenStreetMap,
  gratuit, sans clé). Itinéraires : serveur OSRM de **FOSSGIS** (`routing.openstreetmap.de`, 1 requête/s max).
  Internet nécessaire pour tracer ; les sorties enregistrées (table `planned_routes`) s'affichent hors-ligne
  avec une vignette du parcours, se cochent « faites » et s'exportent en **GPX** (montre, Strava, Komoot…).

## Écran externe du Galaxy Z Flip
- `src/hooks/useCompact.ts` détecte les petits écrans presque carrés : en-tête et titres réduits, barre d'onglets
  en icônes seules, mascotte plus petite, mode guidé allégé (animation réduite, sans silhouette des muscles).

## Démonstrations d'exercices
- Images de départ / d'arrivée de 82 exercices issues de **Free Exercise DB**
  (https://github.com/yuhonas/free-exercise-db, domaine public / Unlicense), redimensionnées dans
  `assets/exercises/` et jouées en fondu enchaîné (`ExerciseAnimation.tsx`) dans le mode guidé et les tutos.

## Mascotte et thème
- La mascotte choisie est partout : coach de l'écran d'accueil (message selon l'heure, les calories, la séance du jour),
  réaction à chaque produit scanné (saute de joie, approuve, hésite ou fait « beurk » selon la note),
  félicitations en grand après une séance (`celebrate()` dans `MascotCelebration.tsx`), recherche et produit inconnu.
- **20 mascottes** (tigre, panda, koala, chat, rhinocéros, crocodile, requin, panda roux, loup, raton laveur, ours, singe,
  lapin, lion, shiba, renard, pingouin, hibou, écureuil, grenouille) vectorisées en SVG
  depuis `assets/mascots-src/*.png` avec `scripts/vectorize-mascot.py` (quantification couleur + contours lissés, OpenCV),
  stockées dans `src/mascots/svg/`. Chacune joue le geste de sa discipline (`src/components/MascotView.tsx`) :
  haltères, développé, kettlebell, tractions, boxe, course, corde à sauter ou yoga, avec ombre et effets (sueur, impact, étincelle).
  Choix dans Réglages → Apparence (ou « Surprise » : une mascotte au hasard à chaque ouverture).
- **Hali**, la mascotte, est dessinée en vectoriel (`react-native-svg`) et animée (`Animated`, pilote natif) :
  `src/components/Mascot.tsx`. Elle soulève son haltère à l'ouverture (`StartupSplash.tsx`) et prend la couleur
  d'accent du thème.
- Le thème est lu de façon synchrone au démarrage (`expo-sqlite/kv-store`) dans `src/theme.ts`, avant la création
  des styles ; l'appliquer recharge l'appli (`reloadAppAsync`).

## Sauvegarde des données
Réglages → **Exporter fittracker.db** (copie exacte de la base, après checkpoint WAL) ou **Exporter en JSON**.
Le fichier peut être envoyé vers Drive, par mail, etc. via la feuille de partage Android.
