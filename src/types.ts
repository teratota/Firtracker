export type WorkoutCategory = 'Musculation' | 'Cardio' | 'Hybride';

export const WORKOUT_CATEGORIES: WorkoutCategory[] = ['Musculation', 'Cardio', 'Hybride'];

export type MealType = 'Petit-déj' | 'Déjeuner' | 'Dîner' | 'Collation';

export const MEAL_TYPES: MealType[] = ['Petit-déj', 'Déjeuner', 'Dîner', 'Collation'];

export interface Workout {
  id: number;
  title: string;
  category: WorkoutCategory;
  date: string;
  notes: string | null;
}

export interface WorkoutSet {
  id: number;
  workout_id: number;
  exercise_name: string;
  set_number: number;
  reps: number | null;
  weight_kg: number | null;
  distance_km: number | null;
  duration_minutes: number | null;
}

export interface WorkoutWithSets extends Workout {
  sets: WorkoutSet[];
}

export interface NewWorkout {
  title: string;
  category: WorkoutCategory;
  date: string;
  notes: string | null;
}

export interface NewWorkoutSet {
  exercise_name: string;
  set_number: number;
  reps: number | null;
  weight_kg: number | null;
  distance_km: number | null;
  duration_minutes: number | null;
}

export interface NutritionLog {
  id: number;
  date: string;
  meal_type: string;
  food_name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
}

export type NewNutritionLog = Omit<NutritionLog, 'id'>;

export interface NutritionTotals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
}

export interface RoutineTemplate {
  id: number;
  name: string;
  category: WorkoutCategory;
  structure_json: string;
}

export interface UserSettings {
  target_calories: number;
  target_protein: number;
  target_carbs: number;
  target_fats: number;
  target_steps: number;
}

export interface AppStats {
  workouts: number;
  sets: number;
  nutrition_logs: number;
  routines: number;
  step_days: number;
}
