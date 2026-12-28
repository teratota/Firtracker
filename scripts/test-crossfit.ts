import { readFileSync, existsSync } from 'node:fs';
import { EXERCISES, findExercise, searchExercises } from '../src/data/exercises.ts';
import { GUIDES } from '../src/data/exerciseGuides.ts';
import { formExerciseFor } from '../src/form/analysis.ts';

const fail = (m: string) => { throw new Error(m); };

// Chaque nom et alias mène à son propre exercice (pas d'alias volé par un autre).
for (const e of EXERCISES)
  for (const n of [e.name, ...(e.aliases ?? [])]) if (findExercise(n) !== e) fail(`« ${n} » → ${findExercise(n)?.name}, attendu ${e.name}`);

// Le filtre CrossFit ne montre que du CrossFit, et chaque mouvement a sa fiche.
const cf = searchExercises('', 'CrossFit');
if (cf.length < 30 || cf.some((e) => !e.crossfit)) fail(`filtre CrossFit : ${cf.length}`);
for (const e of cf) if (!GUIDES[e.name]?.steps.length) fail(`fiche manquante : ${e.name}`);
if (searchExercises('snatch', 'CrossFit').length !== 2) fail('recherche + filtre');
if (searchExercises('', 'Abdos').some((e) => e.group !== 'Abdos')) fail('filtre par muscle');

// Matériel déclaré pour chaque mouvement (sinon « Mon matériel » le croirait faisable sans rien).
const gym = readFileSync(new URL('../src/data/homeGym.ts', import.meta.url), 'utf8');
for (const e of cf) if (!gym.includes(`  '${e.name}': `) && !gym.includes(`  ${e.name}: `)) fail(`matériel manquant : ${e.name}`);

// Images : noms connus et fichiers présents.
const media = readFileSync(new URL('../src/data/exerciseMedia.ts', import.meta.url), 'utf8');
for (const [, n] of media.matchAll(/^ {2}'(.+?)': \[/gm)) if (findExercise(n)?.name !== n) fail(`image sans exercice : ${n}`);
for (const [, f] of media.matchAll(/\.\.\/\.\.\/(assets\/[^']+)/g)) if (!existsSync(new URL(`../${f}`, import.meta.url))) fail(`image absente : ${f}`);

// Analyse vidéo : pas de mauvais modèle sur les nouveaux mouvements.
const forms: [string, string | null][] = [['Overhead squat', 'squat'], ['Push press', 'press'], ['Handstand push-up', null], ['Pistol squat', null], ['Sumo deadlift high pull', null], ['Wall ball', null]];
for (const [n, id] of forms) if (formExerciseFor(n) !== id) fail(`analyse ${n} → ${formExerciseFor(n)}`);

console.log('OK', cf.length, 'mouvements de CrossFit,', EXERCISES.length, 'exercices');
