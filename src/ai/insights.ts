import { ToolDef } from './claude';
import { callLLM } from './llm';
import { buildContext, SYSTEM_BASE } from './coach';
import { getDb, getNutritionTotals, getSettings } from '../db/database';
import { mondayOf, addDays } from '../motivation/motivation';
import { todayISO } from '../utils/format';

/** Bilans hebdomadaires et recettes générés par le coach IA. */

// ----- Bilan de la semaine ---------------------------------------------------------------

export interface WeeklyReport {
  title: string;
  summary: string;
  scores: { area: string; emoji: string; score: number; comment: string }[];
  wins: string[];
  improve: string[];
  goals: { goal: string; why: string }[];
}

const REPORT_TOOL: ToolDef = {
  name: 'bilan_semaine',
  description: 'Bilan de la semaine écoulée et objectifs pour la suivante.',
  input_schema: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Titre accrocheur avec un emoji' },
      summary: { type: 'string', description: 'Résumé en 2-3 phrases' },
      scores: {
        type: 'array',
        minItems: 4,
        maxItems: 5,
        items: {
          type: 'object',
          properties: {
            area: { type: 'string', enum: ['Entraînement', 'Alimentation', 'Sommeil', 'Activité', 'Poids', 'Hydratation'] },
            emoji: { type: 'string' },
            score: { type: 'integer', description: 'Note sur 10' },
            comment: { type: 'string', description: 'Une phrase' },
          },
          required: ['area', 'emoji', 'score', 'comment'],
        },
      },
      wins: { type: 'array', items: { type: 'string' }, description: '2 ou 3 points forts concrets, chiffrés si possible' },
      improve: { type: 'array', items: { type: 'string' }, description: '1 à 3 points à améliorer' },
      goals: {
        type: 'array',
        minItems: 3,
        maxItems: 3,
        items: {
          type: 'object',
          properties: { goal: { type: 'string', description: 'Objectif mesurable pour la semaine prochaine' }, why: { type: 'string' } },
          required: ['goal', 'why'],
        },
      },
    },
    required: ['title', 'summary', 'scores', 'wins', 'improve', 'goals'],
  },
};

/** Semaine concernée : la semaine en cours le dimanche, sinon la semaine précédente. */
export function reportWeek(today = todayISO()): { monday: string; sunday: string } {
  const [y, m, d] = today.split('-').map(Number);
  const isSunday = new Date(y, m - 1, d).getDay() === 0;
  const monday = isSunday ? mondayOf(today) : addDays(mondayOf(today), -7);
  return { monday, sunday: addDays(monday, 6) };
}

export async function getReports(): Promise<{ week: string; created_at: string; report: WeeklyReport }[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ week: string; created_at: string; content_json: string }>('SELECT * FROM ai_reports ORDER BY week DESC LIMIT 12');
  return rows.flatMap((r) => {
    try {
      return [{ week: r.week, created_at: r.created_at, report: JSON.parse(r.content_json) as WeeklyReport }];
    } catch {
      return [];
    }
  });
}

export async function aiWeeklyReport(): Promise<{ week: string; report: WeeklyReport }> {
  const { monday, sunday } = reportWeek();
  const ctx = await buildContext();
  const { toolInput } = await callLLM({
    system: `${SYSTEM_BASE}\n\nDonnées de l'utilisateur :\n${ctx}`,
    messages: [
      {
        role: 'user',
        content: `Fais mon bilan de la semaine du ${monday} au ${sunday} (entraînement, alimentation, sommeil, activité, poids, hydratation selon les données disponibles), bienveillant mais honnête, puis donne-moi 3 objectifs précis et réalistes pour la semaine prochaine.`,
      },
    ],
    tool: REPORT_TOOL,
    maxTokens: 3000,
  });
  if (!toolInput?.summary) throw new Error('Réponse du coach incomplète, réessaie.');
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO ai_reports (week, created_at, content_json) VALUES (?, ?, ?)', [monday, new Date().toISOString(), JSON.stringify(toolInput)]);
  return { week: monday, report: toolInput as WeeklyReport };
}

// ----- Recettes ------------------------------------------------------------------------------

export interface Recipe {
  name: string;
  emoji: string;
  minutes: number;
  servings: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  ingredients: string[];
  steps: string[];
  tip?: string;
}

const RECIPE_TOOL: ToolDef = {
  name: 'proposer_recettes',
  description: 'Propose des recettes saines et simples.',
  input_schema: {
    type: 'object',
    properties: {
      intro: { type: 'string', description: 'Une phrase' },
      recipes: {
        type: 'array',
        minItems: 1,
        maxItems: 3,
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            emoji: { type: 'string' },
            minutes: { type: 'integer', description: 'Temps total' },
            servings: { type: 'integer' },
            kcal: { type: 'integer', description: 'Par portion' },
            protein_g: { type: 'integer', description: 'Par portion' },
            carbs_g: { type: 'integer', description: 'Par portion' },
            fats_g: { type: 'integer', description: 'Par portion' },
            ingredients: { type: 'array', items: { type: 'string' }, description: 'Avec quantités en grammes ou unités' },
            steps: { type: 'array', items: { type: 'string' } },
            tip: { type: 'string' },
          },
          required: ['name', 'emoji', 'minutes', 'servings', 'kcal', 'protein_g', 'carbs_g', 'fats_g', 'ingredients', 'steps'],
        },
      },
    },
    required: ['intro', 'recipes'],
  },
};

export interface RecipeRequest {
  mode: 'macros' | 'frigo';
  meal: string;
  fridge?: string;
  extra?: string;
}

export async function remainingMacros() {
  const [s, t] = await Promise.all([getSettings(), getNutritionTotals(todayISO())]);
  return {
    kcal: Math.max(0, Math.round(s.target_calories - t.calories)),
    protein: Math.max(0, Math.round(s.target_protein - t.protein_g)),
    carbs: Math.max(0, Math.round(s.target_carbs - t.carbs_g)),
    fats: Math.max(0, Math.round(s.target_fats - t.fats_g)),
  };
}

export async function aiRecipes(req: RecipeRequest): Promise<{ intro: string; recipes: Recipe[] }> {
  const rest = await remainingMacros();
  const base =
    req.mode === 'frigo'
      ? `Propose 2 recettes pour le ${req.meal} avec surtout ces ingrédients (j'ai aussi les basiques : sel, poivre, huile, épices) : ${req.fridge || 'ce que j’ai'}.`
      : `Propose 3 idées de ${req.meal} qui rentrent dans ce qu'il me reste aujourd'hui : ${rest.kcal} kcal, ${rest.protein} g de protéines, ${rest.carbs} g de glucides, ${rest.fats} g de lipides. Priorité aux protéines.`;
  const { toolInput } = await callLLM({
    system: `Tu es le coach nutrition de l'appli FitTracker. Tu tutoies, en français. Recettes simples, saines, avec des ingrédients de supermarché français, valeurs nutritionnelles réalistes par portion.\n\nDonnées de l'utilisateur :\n${await buildContext()}`,
    messages: [{ role: 'user', content: `${base}${req.extra ? ` Contraintes : ${req.extra}.` : ''}` }],
    tool: RECIPE_TOOL,
    maxTokens: 4000,
  });
  if (!toolInput?.recipes?.length) throw new Error('Réponse du coach incomplète, réessaie.');
  return toolInput as { intro: string; recipes: Recipe[] };
}

/** Ajoute une portion de la recette au journal alimentaire. */
export async function logRecipe(r: Recipe, meal: string) {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO nutrition_logs (date, meal_type, food_name, calories, protein_g, carbs_g, fats_g) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [todayISO(), meal, `${r.emoji} ${r.name}`, r.kcal, r.protein_g, r.carbs_g, r.fats_g]
  );
}
