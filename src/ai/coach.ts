import { ChatMessage, ToolDef } from './claude';
import { activePains } from '../pain/store';
import { LEVELS, zoneOf } from '../pain/zones';
import { callLLM } from './llm';
import { EXERCISES, findExercise } from '../data/exercises';
import {
  getNutritionTotals,
  getRecentHealthActivities,
  getRecentSteps,
  getRecentWorkouts,
  getSettings,
} from '../db/database';
import { activityTitle } from '../health/activities';
import type { NewWorkoutSet, WorkoutCategory } from '../types';
import { sleepContextLines } from '../sleep/sleep';
import { homeGymSummary } from '../data/homeGym';
import { composition, getBodyMeasures, readBodyProfile, readWeightGoal, weeklyRate, weightTrend } from '../body/body';
import { getWaterByDate } from '../water/water';
import { loadMotivationStats } from '../motivation/motivation';
import { getRecords } from '../progress/records';
import { todayISO } from '../utils/format';

/* ------------------------------ Contexte utilisateur ------------------------------ */

function shiftISO(iso: string, delta: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  const pad = (v: number) => (v < 10 ? `0${v}` : String(v));
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

/** Résumé compact des données de l'appli, envoyé au coach pour qu'il personnalise ses réponses. */
export async function buildContext(): Promise<string> {
  const today = todayISO();
  const [settings, workouts, acts, steps] = await Promise.all([
    getSettings(),
    getRecentWorkouts(12),
    getRecentHealthActivities(15),
    getRecentSteps(7),
  ]);
  const days = await Promise.all([0, 1, 2, 3, 4, 5, 6].map((i) => getNutritionTotals(shiftISO(today, -i))));
  const logged = days.filter((d) => d.calories > 0);
  const avg = (k: 'calories' | 'protein_g') =>
    logged.length ? Math.round(logged.reduce((t, d) => t + d[k], 0) / logged.length) : null;
  const lines: string[] = [];
  lines.push(`Date du jour : ${today}.`);
  lines.push(
    `Profil : poids ${settings.body_weight_kg ?? '?'} kg ; objectifs ${settings.target_calories} kcal, ${settings.target_protein} g protéines, ${settings.target_steps} pas/jour ; repos par défaut ${settings.rest_seconds} s.`
  );
  if (workouts.length) {
    lines.push('Dernières séances enregistrées dans FitTracker :');
    for (const w of workouts.slice(0, 10)) {
      const ex = new Map<string, { n: number; best: string }>();
      for (const s of w.sets) {
        const cur = ex.get(s.exercise_name) ?? { n: 0, best: '' };
        cur.n++;
        const v = s.reps ? `${s.reps}${s.weight_kg ? `×${s.weight_kg}kg` : ''}` : s.duration_minutes ? `${s.duration_minutes}min` : '';
        if (v) cur.best = v;
        ex.set(s.exercise_name, cur);
      }
      lines.push(
        `- ${w.date} « ${w.title} » (${w.category}) : ${[...ex.entries()].map(([n, v]) => `${n} ${v.n} séries ${v.best}`).join(' ; ')}`
      );
    }
  } else lines.push('Aucune séance enregistrée pour l’instant.');
  if (acts.length) {
    lines.push('Activités de la montre (Samsung Health) :');
    for (const a of acts.slice(0, 10))
      lines.push(
        `- ${a.date} ${activityTitle(a)} ${Math.round(a.duration_min)} min${a.distance_km ? `, ${a.distance_km} km` : ''}${a.calories ? `, ${a.calories} kcal` : ''}`
      );
  }
  const gym = homeGymSummary();
  lines.push(
    gym
      ? `Matériel disponible à la maison : ${gym}. Pour une séance à la maison, n'utilise que ce matériel (et le poids du corps) et ne dépasse pas les charges max indiquées.`
      : "Matériel à la maison : non renseigné (pour une séance à la maison, privilégie le poids du corps)."
  );
  const pains = activePains();
  if (pains.length)
    lines.push(
      `Douleurs en cours : ${pains.map((x) => `${zoneOf(x.zone).label} (${LEVELS[x.level - 1].label.toLowerCase()} depuis le ${x.since}${x.note ? `, ${x.note}` : ''})`).join(' ; ')}. N'inclus aucun exercice qui sollicite ces zones ; propose des alternatives.`
    );
  lines.push(...(await sleepContextLines()));
  try {
    const m = await getBodyMeasures(shiftISO(today, -60));
    const t = weightTrend(m);
    if (t.length) {
      const r = weeklyRate(t);
      const goal = await readWeightGoal();
      lines.push(
        `Poids (tendance lissée) : ${t[t.length - 1].trend} kg${r !== null ? `, rythme ${r > 0 ? '+' : ''}${r} kg/semaine` : ''}${goal.target ? ` ; objectif ${goal.target} kg` : ''}.`
      );
    }
    const comp = composition(m, await readBodyProfile());
    if (comp.fat !== null)
      lines.push(`Composition : ${comp.fat} % de masse grasse${comp.leanKg ? `, ${comp.leanKg} kg de masse maigre` : ''}${comp.bmr ? `, métabolisme de base ${Math.round(comp.bmr.v)} kcal/j` : ''}.`);
    const water = await getWaterByDate(shiftISO(today, -6), today);
    const wd = Object.values(water);
    if (wd.length) lines.push(`Eau : ${(wd.reduce((a, b) => a + b, 0) / wd.length / 1000).toFixed(1)} L par jour en moyenne (jours notés).`);
    const mot = await loadMotivationStats();
    lines.push(`Motivation : série de ${mot.currentStreak} jours actifs (record ${mot.bestStreak}).`);
    const recs = (await getRecords()).filter((r) => r.kind === 'force' && r.best1rm).slice(0, 6);
    if (recs.length) lines.push(`Records (max estimé sur 1 rép.) : ${recs.map((r) => `${r.name} ${r.best1rm} kg`).join(', ')}.`);
  } catch {
    /* contexte facultatif */
  }
  if (steps.length) lines.push(`Pas des derniers jours : ${steps.map((s) => `${s.date.slice(5)} ${s.steps}`).join(', ')}.`);
  if (logged.length)
    lines.push(`Alimentation (moyenne sur ${logged.length} jours notés) : ${avg('calories')} kcal, ${avg('protein_g')} g protéines.`);
  return lines.join('\n');
}

export const SYSTEM_BASE = `Tu es le coach sportif de l'appli FitTracker. Tu tutoies, tu réponds en français, de façon concrète, motivante et brève (sur mobile).
Règles : sécurité d'abord (échauffement, progressivité, technique) ; tu n'es pas médecin : en cas de douleur, blessure, maladie ou grossesse, conseille d'en parler à un professionnel de santé et adapte prudemment.
Tu t'appuies sur les données de l'utilisateur ci-dessous (séances, activités de la montre, pas, alimentation, sommeil) pour personnaliser : charges et volumes réalistes par rapport à ce qu'il a déjà fait, récupération entre les groupes musculaires, équilibre de la semaine.
Tiens compte du sommeil et de l'indice de récupération : après une nuit courte ou une récupération faible, propose une séance plus légère (volume et intensité réduits, mobilité) ou décale l'effort intense ; quand la récupération est au top, tu peux pousser davantage.`;

/* --------------------------------- Séances (outil) --------------------------------- */

const EXERCISE_NAMES = EXERCISES.map((e) => e.name);

const exerciseSchema = {
  type: 'object',
  properties: {
    name: { type: 'string', enum: EXERCISE_NAMES, description: 'Exercice de la bibliothèque FitTracker' },
    sets: { type: 'integer', minimum: 1, maximum: 8 },
    reps: { type: ['integer', 'null'], description: 'Répétitions par série (null pour un exercice chronométré)' },
    weight_kg: { type: ['number', 'null'], description: 'Charge conseillée en kg, null si poids du corps ou inconnue' },
    minutes: { type: ['number', 'null'], description: 'Durée par série pour gainage / cardio, sinon null' },
    tip: { type: 'string', description: 'Conseil court pour cet exercice (une phrase)' },
  },
  required: ['name', 'sets', 'reps', 'weight_kg', 'minutes'],
};

const sessionSchema = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Titre court de la séance, avec un emoji au début' },
    category: { type: 'string', enum: ['Musculation', 'Cardio', 'Hybride'] },
    duration_min: { type: 'integer' },
    warmup: { type: 'string', description: 'Échauffement en une ou deux phrases' },
    exercises: { type: 'array', items: exerciseSchema, minItems: 2, maxItems: 10 },
    coach_note: { type: 'string', description: 'Message du coach (2 phrases max) qui explique les choix' },
  },
  required: ['title', 'category', 'duration_min', 'exercises', 'coach_note'],
};

const SESSION_TOOL: ToolDef = {
  name: 'proposer_seance',
  description: 'Propose une séance de musculation / fitness structurée.',
  input_schema: sessionSchema,
};

export interface AiExercise {
  name: string;
  sets: number;
  reps: number | null;
  weight_kg: number | null;
  minutes: number | null;
  tip?: string;
}

export interface AiSession {
  title: string;
  category: WorkoutCategory;
  duration_min: number;
  warmup?: string;
  exercises: AiExercise[];
  coach_note: string;
}

/** Transforme une séance IA en séries pour le formulaire / le mode guidé. */
export function sessionToSets(s: AiSession): NewWorkoutSet[] {
  const out: NewWorkoutSet[] = [];
  for (const e of s.exercises) {
    const def = findExercise(e.name);
    if (!def) continue;
    const n = Math.max(1, Math.min(8, Math.round(e.sets || 3)));
    for (let i = 1; i <= n; i++)
      out.push({
        exercise_name: def.name,
        set_number: i,
        reps: e.reps ?? null,
        weight_kg: e.weight_kg ?? null,
        distance_km: null,
        duration_minutes: e.minutes ?? null,
      });
  }
  return out;
}

export async function aiDesignSession(request: string): Promise<AiSession> {
  const ctx = await buildContext();
  const { toolInput } = await callLLM({
    system: `${SYSTEM_BASE}\n\nDonnées de l'utilisateur :\n${ctx}`,
    messages: [{ role: 'user', content: `Crée-moi une séance : ${request}` }],
    tool: SESSION_TOOL,
    maxTokens: 2500,
  });
  if (!toolInput?.exercises?.length) throw new Error('Réponse du coach incomplète, réessaie.');
  return toolInput as AiSession;
}

/* ------------------------------ Planification (outil) ------------------------------ */

export const WEEK_DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

const PLAN_TOOL: ToolDef = {
  name: 'planifier_semaine',
  description: 'Planifie la semaine d’entraînement (séances datées par jour de la semaine).',
  input_schema: {
    type: 'object',
    properties: {
      summary: { type: 'string', description: 'Résumé du plan en 2-3 phrases' },
      sessions: {
        type: 'array',
        minItems: 1,
        maxItems: 7,
        items: {
          type: 'object',
          properties: {
            day: { type: 'string', enum: WEEK_DAYS },
            session: sessionSchema,
          },
          required: ['day', 'session'],
        },
      },
      tips: { type: 'array', items: { type: 'string' }, description: '2 à 4 conseils (récupération, nutrition, sommeil…)' },
    },
    required: ['summary', 'sessions', 'tips'],
  },
};

export interface AiPlan {
  summary: string;
  sessions: { day: string; session: AiSession }[];
  tips: string[];
}

export async function aiPlanWeek(request: string): Promise<AiPlan> {
  const ctx = await buildContext();
  const { toolInput } = await callLLM({
    system: `${SYSTEM_BASE}\n\nDonnées de l'utilisateur :\n${ctx}`,
    messages: [{ role: 'user', content: `Planifie ma semaine d'entraînement (du lundi au dimanche) : ${request}` }],
    tool: PLAN_TOOL,
    maxTokens: 8000,
    timeoutMs: 150000,
  });
  if (!toolInput?.sessions?.length) throw new Error('Réponse du coach incomplète, réessaie.');
  return toolInput as AiPlan;
}

/* ------------------------------------ Discussion ------------------------------------ */

export async function aiChat(history: ChatMessage[]): Promise<string> {
  const ctx = await buildContext();
  const { text } = await callLLM({
    system: `${SYSTEM_BASE}\nRéponds en quelques phrases ou une courte liste, sans tableaux.\n\nDonnées de l'utilisateur :\n${ctx}`,
    messages: history.slice(-20),
    maxTokens: 1200,
  });
  return text || '…';
}
