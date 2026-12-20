# Graph Report - Firtracker  (2026-12-20)

## Corpus Check
- Large corpus: 645 files · ~952,437 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 3090 nodes · 8122 edges · 147 communities (103 shown, 44 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 50 edges (avg confidence: 0.82)
- Token cost: 54,140 input · 0 output

## Community Hubs (Navigation)
- Images d'exercices
- Scripts Python (CI, données)
- Composition corporelle & calories adaptatives
- Activités Health Connect
- Caméra pose & lecteur forme
- Composants UI partagés
- Montre Wear OS (UI)
- Thème & mascottes
- Pas & sync santé
- Navigation App
- Analyse vidéo dans la séance guidée
- Tests analyse de forme
- Animations 3D arts martiaux
- Scan produit & note santé
- Plans de combos boxe
- Planification de sorties
- Générateur séance home gym
- Suivi de course GPS
- Repas: photo & voix
- Rappels & notifications
- Muscles & guides exercices
- Programmes d'entraînement
- Contexte coach & récap
- Lien montre (Wear sync)
- Wiki techniques martiales
- Détection des coups (combat)
- Feuille Coach IA
- Écran séances & repos
- Routines détente
- README: fonctionnalités
- Logo & barre d'onglets
- Motivation & badges
- Planning repas
- Multi-profils
- Caméra native CameraX
- Liste de courses
- Clients LLM (Claude/Gemini)
- Compléments
- Arène 3D (modèle)
- Définitions analyse de forme
- Montre: dépôt de données
- Écran Sac de frappe
- Écran nutrition
- Mascottes animées
- Dépendances Expo
- OCR étiquettes nutrition
- Records & progrès
- Sommeil
- Sauvegarde/restauration
- Tests boxe & martial
- Minuteur intervalles
- Séance boxe guidée
- Écran détente
- Dépendances natives
- OCR & pose natifs (Kotlin)
- Graphiques sommeil
- Widget Android
- Journal des douleurs
- Analyses IA
- Catalogue exercices & MET
- Coach IA
- Suivi corps (avatar 3e pers.)
- Micronutriments
- Jeûne
- Config app.json
- Génération d'icônes
- Défis entre profils
- Animations des coups de boxe
- Géométrie articulaire
- CI: émulateur
- Tests détente
- Base Ciqual
- Combattant 3D (Fighter)
- Calculateur de disques
- Narrateur audio
- Service événements Wear
- Contrôle de garde
- Montre: activité principale
- Surcharge progressive
- Export de données
- Récap hebdo
- Builder de séances détente
- CI: build APK
- CI: étapes
- Disponibilité (FC/VFC)
- Parseur vocal repas
- Scanner code-barres
- Prototype combat réel
- Arène & bras joueur
- Suivi forme en direct
- Réactions mascotte
- Choix de voix FR
- Données cardiaques
- Rappel coucher
- CI: env
- Module Wear natif
- Module OCR
- Synthèse sommeil
- Module pose natif
- README: détente & intervalles
- Scanner d'étiquette
- Repas à la voix
- Détection de vue (face/profil)
- CI: captures
- Config Metro & ABI
- Dépendances dev
- Scripts npm
- README: nutrition IA
- Config TypeScript
- README: cartes & GPS
- Gants 3D
- README: calories adaptatives
- package (petit groupe)
- package (petit groupe)
- package (petit groupe)
- package (petit groupe)
- package (petit groupe)
- package (petit groupe)
- SleepScreen (petit groupe)

## God Nodes (most connected - your core abstractions)
1. `getDb()` - 124 edges
2. `todayISO()` - 95 edges
3. `Button()` - 84 edges
4. `react` - 83 edges
5. `react-native` - 82 edges
6. `WorkoutsScreen()` - 72 edges
7. `Colors` - 72 edges
8. `colors` - 72 edges
9. `Card()` - 68 edges
10. `Chip()` - 63 edges

## Surprising Connections (you probably didn't know these)
- `App()` --calls--> `celebrate()`  [EXTRACTED]
  App.tsx → src/components/MascotCelebration.tsx
- `App()` --calls--> `MascotCelebrationHost()`  [EXTRACTED]
  App.tsx → src/components/MascotCelebration.tsx
- `App()` --calls--> `initDatabase`  [EXTRACTED]
  App.tsx → src/db/database.ts
- `App()` --calls--> `runAdaptiveAuto()`  [EXTRACTED]
  App.tsx → src/nutrition/adaptiveAuto.ts
- `App()` --calls--> `initReminders()`  [EXTRACTED]
  App.tsx → src/reminders/reminders.ts

## Import Cycles
- 2-file cycle: `src/programs/store.ts -> src/widget/widgetTask.tsx -> src/programs/store.ts`

## Hyperedges (group relationships)
- **Nutrition scanning (photo, label, barcode)** — readme_food_photo_recognition, readme_label_scanner, readme_barcode_scanner, readme_ml_kit [INFERRED 0.85]
- **Route planning map stack** — readme_route_planner, readme_maplibre, readme_openfreemap, readme_osrm_fossgis, readme_gpx_export [EXTRACTED 1.00]
- **Recovery index inputs** — readme_recovery_index, readme_sleep_tracking, readme_form_of_day, readme_ai_coach [EXTRACTED 1.00]

## Communities (147 total, 44 thin omitted)

### Community 2 - "Scripts Python (CI, données)"
Cohesion: 0.09
Nodes (45): key(), main(), adb(), dismiss_system_dialogs(), dump_ocr(), enter_barcode(), find(), find_all() (+37 more)

### Community 3 - "Composition corporelle & calories adaptatives"
Cohesion: 0.06
Nodes (69): a, capped, intake, maint, trend, BodyMeasure, BodyProfile, CalorieAdvice (+61 more)

### Community 4 - "Activités Health Connect"
Cohesion: 0.06
Nodes (56): clock(), duration(), HealthActivityCard(), pace(), pad(), Stat(), styles, Badge() (+48 more)

### Community 5 - "Caméra pose & lecteur forme"
Cohesion: 0.07
Nodes (45): fitRect(), PoseCamera(), PoseEvent, expo-keep-awake, react-native-svg, HIDDEN, styles, cueBg() (+37 more)

### Community 6 - "Composants UI partagés"
Cohesion: 0.10
Nodes (40): expo-image-picker, @expo/vector-icons, react, react-native, AlternativesSection(), Props, styles, styles (+32 more)

### Community 8 - "Thème & mascottes"
Cohesion: 0.06
Nodes (26): AppearanceSettings(), apply(), pickMascot(), styles, DEFAULT_MASCOT, FREE_MASCOTS, isMascotUnlocked(), LOCKED (+18 more)

### Community 9 - "Pas & sync santé"
Cohesion: 0.08
Nodes (45): syncBodyFromHealth(), DAY_LETTERS, dayLetter(), formatThousands(), hhmm(), Props, StepsCard(), connect() (+37 more)

### Community 10 - "Navigation App"
Cohesion: 0.09
Nodes (45): App(), IconName, navRef, navTheme, styles, Tab, TAB_ICONS, TabParamList (+37 more)

### Community 11 - "Analyse vidéo dans la séance guidée"
Cohesion: 0.08
Nodes (34): analyzeVideo(), cancelAnalysis(), liveAvailable, NativeCamProps, PoseAnalysis, PoseAnalysisNative, poseAvailable, PoseFrame (+26 more)

### Community 12 - "Tests analyse de forme"
Cohesion: 0.05
Nodes (36): a, alt, announced, b, bench(), bp, c, cu (+28 more)

### Community 13 - "Animations 3D arts martiaux"
Cohesion: 0.09
Nodes (38): LimbId, Props, SPEEDS, styles, TechniqueAnimation(), bone(), goPhase(), ground() (+30 more)

### Community 14 - "Scan produit & note santé"
Cohesion: 0.08
Nodes (35): Nutri-Score, Open Food Facts, ham, nutella, oats, water, onScanned(), searchByName() (+27 more)

### Community 15 - "Plans de combos boxe"
Cohesion: 0.06
Nodes (38): BASE_COMBOS, BOX_STRIKES, buildPlan(), BURSTS, BURSTS_SIMPLE, Call, CallKind, CallStyle (+30 more)

### Community 16 - "Planification de sorties"
Cohesion: 0.08
Nodes (33): exportGpx(), parseGeom(), PlannedRoutes(), actions(), RouteThumb(), styles, toGpx(), ACTIVITY_INFO (+25 more)

### Community 17 - "Générateur séance home gym"
Cohesion: 0.09
Nodes (35): DEFAULT, Prefs, Props, styles, canDo(), capWeight(), GYM_ITEMS, GymItemDef (+27 more)

### Community 18 - "Suivi de course GPS"
Cohesion: 0.13
Nodes (36): askGpsPermission(), clearRun(), computeStats(), elapsedMs(), fmtDuration(), fmtPace(), haversine(), LivePoint (+28 more)

### Community 19 - "Repas: photo & voix"
Cohesion: 0.09
Nodes (29): defaultGrams(), DishComposer(), addFood(), addToJournal(), dishName(), runPhoto(), saveAsDish(), DishDraft (+21 more)

### Community 20 - "Rappels & notifications"
Cohesion: 0.13
Nodes (33): onNutritionLogged(), scheduleFastEnd(), cancelTag(), ensureChannel(), ensureNotifyPermission(), scheduleAt(), scheduleDaily(), scheduleWeekly() (+25 more)

### Community 21 - "Muscles & guides exercices"
Cohesion: 0.11
Nodes (29): BodyMap(), MUSCLE_HOT, Props, styles, ExerciseAnimation(), Props, styles, ExerciseGuideSheet() (+21 more)

### Community 22 - "Programmes d'entraînement"
Cohesion: 0.09
Nodes (28): all, names, sets, deleteRoutine(), deleteWorkout(), deloadWeight(), findProgram(), NextSession (+20 more)

### Community 23 - "Contexte coach & récap"
Cohesion: 0.14
Nodes (30): buildContext(), getBodyMeasures(), syncProfileWeight(), getDb(), getNutritionTotals(), getRecentSteps(), getRecentWorkouts(), getRoutines() (+22 more)

### Community 24 - "Lien montre (Wear sync)"
Cohesion: 0.11
Nodes (26): connectedWatches(), drainEvents(), onWearEvent(), putState(), wearAvailable, WearLink, WearLinkNative, check() (+18 more)

### Community 25 - "Wiki techniques martiales"
Cohesion: 0.07
Nodes (29): expo-speech, LEVEL_LABELS, Props, styles, CATEGORY_LABELS, CHAMBER, CHIN, GONGBU (+21 more)

### Community 26 - "Détection des coups (combat)"
Cohesion: 0.08
Nodes (26): expectOne(), fail(), frame(), GUARD, lerp(), play(), Pts, Props (+18 more)

### Community 27 - "Feuille Coach IA"
Cohesion: 0.11
Nodes (31): MODELS, saveApiKey(), saveModel(), AiPlan, AiSession, saveGeminiKey(), Provider, saveProvider() (+23 more)

### Community 28 - "Écran séances & repos"
Cohesion: 0.11
Nodes (31): sessionToSets(), RestTimer(), addRoutine(), getLastPerformances(), getRecentHealthActivities(), parseRoutineSets(), applyMacroCalories(), computeSetNumbers() (+23 more)

### Community 29 - "Routines détente"
Cohesion: 0.08
Nodes (31): Block, BODY_PARTS, BreathPattern, BreathPhase, CARRE, COHERENCE, Cue, estimateSeconds() (+23 more)

### Community 30 - "README: fonctionnalités"
Cohesion: 0.09
Nodes (30): Widget Android (react-native-android-widget), Scanner de codes-barres (EAN/UPC), Écran externe Galaxy Z Flip (mode compact), Tables daily_steps / health_activities, Wear Data Layer (/state, /event), EAS Build (profil preview), FitTracker, Forme du jour (FC repos, VFC) (+22 more)

### Community 31 - "Logo & barre d'onglets"
Cohesion: 0.08
Nodes (25): react-native-safe-area-context, LOGO_H_RATIO, logoHorizontalSvg(), AmbientGlow(), IconName, ICONS, shadow, styles (+17 more)

### Community 32 - "Motivation & badges"
Cohesion: 0.15
Nodes (25): MotivationCard(), badgesNeeded(), MASCOTS, achievementsAfterWorkout(), badgeLines(), addDays(), b(), BadgeDef (+17 more)

### Community 33 - "Planning repas"
Cohesion: 0.14
Nodes (30): addPlannedMeal(), copyMealPlan(), deletePlannedMeal(), getMealPlan(), PlannedMeal, updatePlannedServings(), dishTotals(), addDays() (+22 more)

### Community 34 - "Multi-profils"
Cohesion: 0.16
Nodes (26): initDatabase, switchDatabase(), ACTIVE_KEY, activeProfileId(), dbNameFor(), MAIN_PROFILE, loadChallenge(), scoreFrom() (+18 more)

### Community 36 - "Liste de courses"
Cohesion: 0.11
Nodes (27): addShoppingItem(), clearShopping(), deleteShoppingItem(), getCustomFoods(), getSavedDishes(), getShoppingItems(), setShoppingChecked(), ShoppingItem (+19 more)

### Community 37 - "Clients LLM (Claude/Gemini)"
Cohesion: 0.18
Nodes (24): expo-secure-store, expo-sqlite, callClaude(), CallOptions, ChatMessage, ClaudeError, DEFAULT_MODEL, getApiKey() (+16 more)

### Community 38 - "Compléments"
Cohesion: 0.15
Nodes (24): Props, styles, SupplementsCard(), toggle(), Draft, EMPTY, styles, SupplementsScreen() (+16 more)

### Community 39 - "Arène 3D (modèle)"
Cohesion: 0.09
Nodes (23): _a, avatarPose(), v(), _b, base64ToBuffer(), clonePose(), createArena(), ensureTextDecoder() (+15 more)

### Community 40 - "Définitions analyse de forme"
Cohesion: 0.08
Nodes (22): BONES, CheckDef, CheckResult, EXERCISE_LIST, ExerciseDef, fr(), FrameData, FULL_BONES (+14 more)

### Community 41 - "Montre: dépôt de données"
Cohesion: 0.14
Nodes (7): fmtL(), Home(), WatchExercise, WatchRepo, WatchSession, WatchSet, WatchState

### Community 42 - "Écran Sac de frappe"
Cohesion: 0.11
Nodes (22): boxingTitle(), label(), CALL_STYLES, DISCIPLINES, levelHelp(), sides(), strikeLabel(), TEMPOS (+14 more)

### Community 43 - "Écran nutrition"
Cohesion: 0.10
Nodes (26): Props, Props, LinkTiles(), Props, CustomFood, deleteCustomFood(), deleteNutritionLog(), deleteSavedDish() (+18 more)

### Community 44 - "Mascottes animées"
Cohesion: 0.13
Nodes (22): Mascot(), Props, shade(), Props, Celebration, Drawing, CYCLES, FX (+14 more)

### Community 45 - "Dépendances Expo"
Cohesion: 0.08
Nodes (25): dependencies, expo-asset@~58.0.21, expo-image-picker@~58.0.10, expo-keep-awake@~58.0.4, expo-secure-store@~58.0.3, expo-speech@~58.0.4, expo-sqlite@~58.0.18, expo-status-bar@~58.0.5 (+17 more)

### Community 46 - "OCR étiquettes nutrition"
Cohesion: 0.12
Nodes (19): base, expected, bareNumber(), buildRows(), LabelKey, norm(), numbers(), NumTok (+11 more)

### Community 47 - "Records & progrès"
Cohesion: 0.16
Nodes (19): LineChart(), allSets(), computeRecords(), exerciseHistory(), ExerciseRecord, getRecords(), muscleLabel(), NewRecord (+11 more)

### Community 48 - "Sommeil"
Cohesion: 0.12
Nodes (22): Props, SleepJournalRow, SleepNightRow, upsertSleepNights(), addManualNight(), bedtimeMinutes(), DEFAULT_SLEEP_PREFS, hasSleepPermission() (+14 more)

### Community 49 - "Sauvegarde/restauration"
Cohesion: 0.11
Nodes (22): expo-document-picker@~58.0.5, expo-file-system@~58.0.16, expo-sharing@~58.0.24, Sauvegarde et restauration JSON, expo-document-picker, expo-file-system, expo-sharing, AutoBackupState (+14 more)

### Community 50 - "Tests boxe & martial"
Cohesion: 0.10
Nodes (17): g, h, p, pose(), q, Anim, anims, c0 (+9 more)

### Community 51 - "Minuteur intervalles"
Cohesion: 0.15
Nodes (17): circ, tab, buildPhases(), DEFAULT_CONFIG, IntervalConfig, IntervalMode, MODES, Phase (+9 more)

### Community 52 - "Séance boxe guidée"
Cohesion: 0.16
Nodes (19): BoxingPlan, LEVELS, plannedStrikes(), BoxingResult, BoxingSession(), command(), elapsedNow(), finish() (+11 more)

### Community 53 - "Écran détente"
Cohesion: 0.13
Nodes (22): CALM, CATEGORIES, Category, MeditationLog, minutesSince(), PHASE_LABEL, Program, ProgramId (+14 more)

### Community 54 - "Dépendances natives"
Cohesion: 0.09
Nodes (22): expo-build-properties@~58.0.12, expo-camera@~58.0.14, expo-image-manipulator@~58.0.16, expo-location@~58.0.24, expo-notifications@~58.1.11, expo-speech-recognition@~58.2.0, react-native-health-connect@~4.1.3, three@^0.187.0 (+14 more)

### Community 56 - "Graphiques sommeil"
Cohesion: 0.14
Nodes (20): SleepCard(), DAY_LETTERS, Hypnogram(), ScoreRing(), SleepBars(), StageBar(), styles, deleteSleepNight() (+12 more)

### Community 57 - "Widget Android"
Cohesion: 0.18
Nodes (17): react-native-android-widget, C(), FitWidget(), Hex, Tile(), WidgetData, Hex, SessionWidget() (+9 more)

### Community 58 - "Journal des douleurs"
Cohesion: 0.18
Nodes (15): healed, knee, readPrefs(), WorkoutGenerator(), activePains(), readPains(), savePains(), LEVELS (+7 more)

### Community 59 - "Analyses IA"
Cohesion: 0.19
Nodes (19): SYSTEM_BASE, aiRecipes(), aiWeeklyReport(), getReports(), logRecipe(), Recipe, RECIPE_TOOL, RecipeRequest (+11 more)

### Community 60 - "Catalogue exercices & MET"
Cohesion: 0.13
Nodes (20): ExercisePicker(), Props, CalorieParams, DEFAULT_MET, distanceKcal(), Equipment, estimateSetKcal(), estimateWorkoutKcal() (+12 more)

### Community 61 - "Coach IA"
Cohesion: 0.12
Nodes (18): Coach IA (Gemini ou Claude), Claude Messages API (Sonnet/Haiku/Opus 5.5), Gemini (Google AI Studio), aiChat(), aiDesignSession(), AiExercise, aiPlanWeek(), EXERCISE_NAMES (+10 more)

### Community 62 - "Suivi corps (avatar 3e pers.)"
Cohesion: 0.13
Nodes (10): BASE, BodyTracker, P(), clamp(), DEFAULT_LEN, Dir, J, Seg (+2 more)

### Community 63 - "Micronutriments"
Cohesion: 0.13
Nodes (17): a, days, worst, fmt(), MicrosCard(), getMicrosByDay(), analyzeMicros(), DayMicros (+9 more)

### Community 64 - "Jeûne"
Cohesion: 0.23
Nodes (17): celebrate(), currentFast(), deleteFast(), endFast(), Fast, fastHistory(), fastHours(), PRESETS (+9 more)

### Community 65 - "Config app.json"
Cohesion: 0.11
Nodes (17): backgroundColor, foregroundImage, adaptiveIcon, edgeToEdgeEnabled, package, permissions, versionCode, expo (+9 more)

### Community 66 - "Génération d'icônes"
Cohesion: 0.14
Nodes (14): ACCENT, assetsDir, BG, chunk(), crc32(), CRC_TABLE, drawIcon(), encodePNG() (+6 more)

### Community 67 - "Défis entre profils"
Cohesion: 0.17
Nodes (14): pts, r, scores, EmptyText(), ChallengeMetric, METRICS, ProfileScore, Ranking (+6 more)

### Community 68 - "Animations des coups de boxe"
Cohesion: 0.14
Nodes (14): BoxStrike, GLOSSARY, Stance, STRIKES, CHIN_L, CHIN_R, DIP, GUARD (+6 more)

### Community 69 - "Géométrie articulaire"
Cohesion: 0.16
Nodes (14): analyzeSide(), elbow(), hip(), knee(), lean(), detectReps(), r1(), angle() (+6 more)

### Community 70 - "CI: émulateur"
Cohesion: 0.12
Nodes (17): with, api-level, arch, compression-level, disable-animations, distribution, emulator-options, gradle-version (+9 more)

### Community 71 - "Tests détente"
Cohesion: 0.14
Nodes (11): logs, missing, phases, ranked, voices, AUDIO_FILES, AUDIO_INDEX, breathAt() (+3 more)

### Community 72 - "Base Ciqual"
Cohesion: 0.16
Nodes (15): match(), BY_CODE, CIQUAL_SOURCE, emptyNutrients(), FIELD_INDEX, FOODS, normalize(), NutrientKey (+7 more)

### Community 73 - "Combattant 3D (Fighter)"
Cohesion: 0.19
Nodes (7): aim(), clamp(), Fighter, B(), limb(), placeGlove(), V()

### Community 74 - "Calculateur de disques"
Cohesion: 0.24
Nodes (12): fmt(), PlateLine(), readPlatePrefs(), styles, ALL_PLATES, BARS, DEFAULT_PLATES, fmt() (+4 more)

### Community 75 - "Narrateur audio"
Cohesion: 0.15
Nodes (9): blockAt(), programById(), Narrator, SessionModal(), elapsedNow(), togglePause(), speechOptions(), listen() (+1 more)

### Community 77 - "Contrôle de garde"
Cohesion: 0.18
Nodes (9): at(), bodyScale(), dist(), GUARD_DEFAULTS, GuardEvent, GuardOptions, guardSpeech(), GuardTracker (+1 more)

### Community 78 - "Montre: activité principale"
Cohesion: 0.19
Nodes (6): App(), fmtKg(), MainActivity, RestTimer(), SessionDetail(), Sessions()

### Community 79 - "Surcharge progressive"
Cohesion: 0.24
Nodes (11): cases, expect, describe(), fmtKg(), LoadKind, loadStep(), OverloadHint, overloadHint() (+3 more)

### Community 80 - "Export de données"
Cohesion: 0.19
Nodes (13): exportAllAsJson(), cacheDir(), ensureSharing(), exportDatabase(), exportJson(), sleepContextLines(), DAYS, formatLongDate() (+5 more)

### Community 81 - "Récap hebdo"
Cohesion: 0.23
Nodes (11): ResultsList(), Chip(), Recap, delta(), hm(), n(), RecapImage(), RecapScreen() (+3 more)

### Community 82 - "Builder de séances détente"
Cohesion: 0.41
Nodes (6): Builder, buildMeditation(), buildSophro(), cycleSeconds(), patternIntro(), speakSeconds()

### Community 83 - "CI: build APK"
Cohesion: 0.17
Nodes (10): concurrency, cancel-in-progress, group, jobs, name, on, push, workflow_dispatch (+2 more)

### Community 84 - "CI: étapes"
Cohesion: 0.23
Nodes (12): steps, FITTRACKER_KEYSTORE, WEAR_VERSION_CODE, steps, continue-on-error, env, id, if (+4 more)

### Community 85 - "Disponibilité (FC/VFC)"
Cohesion: 0.32
Nodes (10): base, r, clamp01(), HeartSignal, heartSignal(), mean(), restingFromSamples(), sd() (+2 more)

### Community 86 - "Parseur vocal repas"
Cohesion: 0.24
Nodes (10): cases, norm(), NUMBER_WORDS, parseNumber(), parseSpokenMeal(), pieceGrams(), PIECES, SpokenItem (+2 more)

### Community 87 - "Scanner code-barres"
Cohesion: 0.21
Nodes (11): BarcodeScanner(), openProduct(), f1(), mealForNow(), ProductSheet(), logIt(), run(), Field() (+3 more)

### Community 88 - "Prototype combat réel"
Cohesion: 0.20
Nodes (7): CombatProto(), handlePose(), onContextCreate(), onPose(), KeepAwake(), newTrack(), StrikeDetector

### Community 89 - "Arène & bras joueur"
Cohesion: 0.23
Nodes (6): Arena, PlayerArms, PoseDef, BodyPose, Arm, ArmState

### Community 90 - "Suivi forme en direct"
Cohesion: 0.21
Nodes (5): InputFrame, readSkeleton(), Skel, LiveTracker, repSpeech()

### Community 91 - "Réactions mascotte"
Cohesion: 0.24
Nodes (11): CoachContext, coachMessage(), fmtH(), MOOD_EMOJI, moodForScore(), pick(), SCAN_LINES, ScanContext (+3 more)

### Community 92 - "Choix de voix FR"
Cohesion: 0.35
Nodes (10): isFrance(), isFrench(), isGeneric(), isNetwork(), pickVoice(), rankFrenchVoices(), score(), VoiceInfo (+2 more)

### Community 93 - "Données cardiaques"
Cohesion: 0.27
Nodes (6): getSleepNights(), getHeartDays(), localDate(), readAll(), syncHeart(), HeartDay

### Community 94 - "Rappel coucher"
Cohesion: 0.33
Nodes (9): updatePrefs(), applyBedtimeReminder(), cancelExisting(), ensureChannel(), reminderMinutes(), bedtimeFor(), minutesToClock(), saveSleepPrefs() (+1 more)

### Community 95 - "CI: env"
Cohesion: 0.22
Nodes (9): env, name, runs-on, timeout-minutes, CI, EXPO_NO_TELEMETRY, GRADLE_OPTS, NODE_OPTIONS (+1 more)

### Community 97 - "Module OCR"
Cohesion: 0.22
Nodes (6): LabelOcr, LabelOcrNative, OcrBox, OcrResult, recognizeText(), scan()

### Community 98 - "Synthèse sommeil"
Cohesion: 0.22
Nodes (7): getDinnerCalories(), getSleepJournal(), loadSleepOverview(), mainNight(), recoveryIndex(), sleepScore(), toNight()

### Community 100 - "README: détente & intervalles"
Cohesion: 0.25
Nodes (5): expo-audio, Minuteur d'intervalles (Tabata, EMOM, AMRAP), Kokoro neural voice ff_siwis, Mode détente (méditation, sophrologie, yoga, pilates), allPhrases()

### Community 101 - "Scanner d'étiquette"
Cohesion: 0.54
Nodes (8): fmt(), LabelScanner(), addToJournal(), amount(), foodName(), per100Numbers(), save(), toNum()

### Community 102 - "Repas à la voix"
Cohesion: 0.32
Nodes (6): shortName(), VoiceMealSheet(), analyze(), save(), isVoiceCommandsActive(), nutrientsFor()

### Community 103 - "Détection de vue (face/profil)"
Cohesion: 0.29
Nodes (5): analyzePoses(), detectView(), nearSide(), vis(), median()

### Community 104 - "CI: captures"
Cohesion: 0.29
Nodes (7): screenshots, contents, name, needs, permissions, runs-on, timeout-minutes

### Community 105 - "Config Metro & ABI"
Cohesion: 0.29
Nodes (5): config, { getDefaultConfig }, expo@~58.1.1, { withAppBuildGradle }, expo

### Community 106 - "Dépendances dev"
Cohesion: 0.29
Nodes (7): devDependencies, @types/react@~19.3.0, @types/three@^0.187.0, typescript@~6.0.3, @types/react, @types/three, typescript

### Community 107 - "Scripts npm"
Cohesion: 0.29
Nodes (7): scripts, android, icons, postinstall, prebuild:android, start, typecheck

### Community 108 - "README: nutrition IA"
Cohesion: 0.29
Nodes (7): Google AIY food_V1 (MobileNet, 2 023 plats), Base Ciqual 2025 (Anses, 3 484 aliments), react-native-fast-tflite, Analyse de plat par photo, Planning des repas et liste de courses, Micronutriments sur 7 jours, Saisie vocale des repas

### Community 109 - "Config TypeScript"
Cohesion: 0.29
Nodes (6): expo/tsconfig.base, compilerOptions, strict, exclude, extends, include

### Community 110 - "README: cartes & GPS"
Cohesion: 0.33
Nodes (6): Sortie GPS en direct, Export GPX, MapLibre GL JS (WebView), OpenFreeMap / OpenStreetMap, OSRM FOSSGIS (routing.openstreetmap.de), Planifier une sortie (tracé sur carte)

## Knowledge Gaps
- **17 isolated node(s):** `expo/tsconfig.base`, `Samsung Health / Galaxy Watch`, `react-native-fast-tflite`, `Nutri-Score`, `2024 Adult Compendium of Physical Activities` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1214 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **44 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `FitTracker` connect `README: fonctionnalités` to `Activités Health Connect`, `Sauvegarde/restauration`, `Coach IA`, `Export de données`, `README: détente & intervalles`, `README: nutrition IA`, `README: cartes & GPS`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **What connects `expo/tsconfig.base`, `Samsung Health / Galaxy Watch`, `react-native-fast-tflite` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Audio méditation (Kokoro)` be split into smaller, more focused modules?**
  _Cohesion score 0.008658008658008658 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Composants UI partagés` to `Composition corporelle & calories adaptatives`, `Activités Health Connect`, `Caméra pose & lecteur forme`, `Thème & mascottes`, `Pas & sync santé`, `Navigation App`, `Analyse vidéo dans la séance guidée`, `Animations 3D arts martiaux`, `Planification de sorties`, `Générateur séance home gym`, `Suivi de course GPS`, `Repas: photo & voix`, `Rappels & notifications`, `Muscles & guides exercices`, `Programmes d'entraînement`, `Lien montre (Wear sync)`, `Wiki techniques martiales`, `Feuille Coach IA`, `Logo & barre d'onglets`, `Motivation & badges`, `Planning repas`, `Multi-profils`, `Liste de courses`, `Compléments`, `Écran Sac de frappe`, `Écran nutrition`, `Mascottes animées`, `Dépendances Expo`, `Records & progrès`, `Minuteur intervalles`, `Séance boxe guidée`, `Écran détente`, `Dépendances natives`, `Graphiques sommeil`, `Widget Android`, `Journal des douleurs`, `Analyses IA`, `Jeûne`, `Défis entre profils`, `Animations des coups de boxe`, `Calculateur de disques`, `Récap hebdo`?**
  _High betweenness centrality (0.056) - this node is a cross-community bridge._
- **Should `Images d'exercices` be split into smaller, more focused modules?**
  _Cohesion score 0.016666666666666666 - nodes in this community are weakly interconnected._
- **Why does `react-native` connect `Composants UI partagés` to `Composition corporelle & calories adaptatives`, `Activités Health Connect`, `Caméra pose & lecteur forme`, `Thème & mascottes`, `Pas & sync santé`, `Navigation App`, `Analyse vidéo dans la séance guidée`, `Animations 3D arts martiaux`, `Planification de sorties`, `Générateur séance home gym`, `Suivi de course GPS`, `Repas: photo & voix`, `Rappels & notifications`, `Muscles & guides exercices`, `Programmes d'entraînement`, `Lien montre (Wear sync)`, `Wiki techniques martiales`, `Feuille Coach IA`, `Logo & barre d'onglets`, `Motivation & badges`, `Planning repas`, `Multi-profils`, `Liste de courses`, `Compléments`, `Écran Sac de frappe`, `Écran nutrition`, `Mascottes animées`, `Dépendances Expo`, `Records & progrès`, `Minuteur intervalles`, `Séance boxe guidée`, `Écran détente`, `Dépendances natives`, `Graphiques sommeil`, `Journal des douleurs`, `Analyses IA`, `Jeûne`, `Défis entre profils`, `Animations des coups de boxe`, `Calculateur de disques`, `Récap hebdo`, `Rappel coucher`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `Scripts Python (CI, données)` be split into smaller, more focused modules?**
  _Cohesion score 0.0904320987654321 - nodes in this community are weakly interconnected._