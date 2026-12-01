# FitTracker

Application Android **100 % hors-ligne** de suivi d'entraînement et de nutrition.
React Native + Expo SDK 54 (TypeScript) · SQLite local (`expo-sqlite`, WAL + clés étrangères).

## Fonctionnalités

| Onglet | Contenu |
| --- | --- |
| 🏠 Aujourd'hui | Date du jour, barres de progression Calories / Protéines / Glucides / Lipides, séances du jour (rafraîchi à chaque changement d'onglet) |
| 🏋️ Entraînement | Minuteur de repos 60/90/120 s, routines en 1 clic, saisie de séance (séries dynamiques Reps / Poids / Dist / Min), sauvegarde en routine, historique |
| 🥗 Nutrition | Favoris en 1 clic, ajout personnalisé par repas, journal du jour avec suppression |
| ⚙️ Réglages | Objectifs journaliers, export du fichier brut `fittracker.db` et export JSON complet |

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
Téléchargement : onglet **Actions** → dernier run → section **Artifacts** → `FitTracker-APK` (zip contenant `app-release.apk`).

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

## Sauvegarde des données
Réglages → **Exporter fittracker.db** (copie exacte de la base, après checkpoint WAL) ou **Exporter en JSON**.
Le fichier peut être envoyé vers Drive, par mail, etc. via la feuille de partage Android.
