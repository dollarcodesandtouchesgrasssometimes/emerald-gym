import type { Id, IsoDate, IsoDateTime } from './common'

/** Member-side fitness model: exercises, workouts, food, water, body progress, assistant. */

// --- Exercises ----------------------------------------------------------------------

export type MuscleGroup = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'legs' | 'glutes' | 'core' | 'full_body' | 'cardio' | 'mobility'
export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'kettlebell' | 'bodyweight' | 'band' | 'cardio_machine'
export type Difficulty = 'beginner' | 'intermediate' | 'advanced'

export interface Exercise {
  id: Id
  name: string
  primaryMuscle: MuscleGroup
  secondaryMuscles: MuscleGroup[]
  equipment: Equipment
  difficulty: Difficulty
  /** One-line summary. */
  instructions: string
  /** Step-by-step cues, in order. */
  steps: string[]
  /** How a set is recorded: weight x reps, reps only (bodyweight), or time. */
  tracking: 'weight_reps' | 'reps' | 'duration'
}

/** One exercise inside a workout: either sets x reps, or a duration for cardio. */
export interface WorkoutExercise {
  exerciseId: Id
  sets: number
  reps: number | null
  durationMinutes: number | null
  restSeconds: number
}

/** A routine exercise can also carry a target weight. */
export interface RoutineExercise extends WorkoutExercise {
  weightKg: number | null
}

/** A workout the member can start: built by them, copied from a program, or made by their trainer. */
export interface WorkoutRoutine {
  id: Id
  memberId: Id
  name: string
  description: string
  source: 'member' | 'trainer' | 'program'
  /** Trainer who built or assigned it. */
  trainerId: Id | null
  /** Program (gym workout template) it was copied from. */
  programId: Id | null
  /** Days of the week it is scheduled on: 0 = Sunday ... 6 = Saturday. */
  scheduledDays: number[]
  exercises: RoutineExercise[]
  createdAt: IsoDateTime
}

export interface SessionSet {
  id: Id
  reps: number | null
  weightKg: number | null
  durationMinutes: number | null
  completed: boolean
}

export interface SessionExercise {
  exerciseId: Id
  restSeconds: number
  sets: SessionSet[]
}

/** A logged workout. `completedAt` is null while it is in progress. */
export interface WorkoutSession {
  id: Id
  memberId: Id
  routineId: Id | null
  name: string
  startedAt: IsoDateTime
  completedAt: IsoDateTime | null
  exercises: SessionExercise[]
  notes: string
  /** Total paused time in ms, and when the current pause began (active sessions only). */
  pausedMs?: number
  pausedAt?: IsoDateTime | null
}

// --- Nutrition ----------------------------------------------------------------------

export type MealType = 'breakfast' | 'lunch' | 'snack' | 'dinner'
/** From most to least restrictive. A vegetarian can eat vegan food, and so on. */
export type DietType = 'vegan' | 'vegetarian' | 'eggetarian' | 'non_vegetarian'

export type FoodCategory = 'grains' | 'pulses' | 'dairy' | 'eggs_meat_fish' | 'protein' | 'vegetables' | 'fruits' | 'nuts_seeds' | 'meals' | 'snacks' | 'beverages' | 'other'

export interface Food {
  id: Id
  name: string
  cuisine: 'indian' | 'international'
  category: FoodCategory
  /** Human serving description, e.g. '1 bowl (200 g)'. */
  servingSize: string
  /** Grams in one serving, when known, so quantities can be entered in grams. */
  servingGrams: number | null
  calories: number
  proteinGrams: number
  carbsGrams: number
  fatGrams: number
  diet: DietType
  /** Null for the gym's starter database; otherwise the member who created it. */
  createdByMemberId: Id | null
}

/** A food and how many servings of it. */
export interface FoodPortion {
  foodId: Id
  servings: number
}

export interface NutritionLogEntry {
  id: Id
  memberId: Id
  date: IsoDate
  meal: MealType
  foodId: Id
  servings: number
  loggedAt: IsoDateTime
  /** Set when the entry was copied from the meal planner; prevents logging it twice. */
  plannedItemId: Id | null
}

/** A reusable group of foods. memberId null = a starter template from the gym. */
export interface SavedMeal {
  id: Id
  memberId: Id | null
  name: string
  meal: MealType | null
  items: FoodPortion[]
  createdAt: IsoDateTime
}

export interface PlannedItem extends FoodPortion {
  id: Id
}

/** A meal planned for a day. Never counted as eaten until logged. */
export interface PlannedMeal {
  id: Id
  memberId: Id
  date: IsoDate
  meal: MealType
  name: string
  items: PlannedItem[]
  source: 'member' | 'trainer'
}

export interface WaterLogEntry {
  id: Id
  memberId: Id
  date: IsoDate
  millilitres: number
}

export interface NutritionTargets {
  memberId: Id
  calories: number
  proteinGrams: number
  carbsGrams: number
  fatGrams: number
  waterMillilitres: number
  source: 'member' | 'trainer' | 'calculator'
}

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active'

/** Body and preference details used by the calculators and goals. */
export interface FitnessProfile {
  memberId: Id
  heightCm: number | null
  activityLevel: ActivityLevel
  /** 'any' = no dietary restriction. */
  diet: DietType | 'any'
  goalWeightKg: number | null
  goalBodyFatPercent: number | null
  goalWaistCm: number | null
}

export interface BodyMeasurement {
  id: Id
  memberId: Id
  measuredOn: IsoDate
  weightKg: number | null
  bodyFatPercent: number | null
  waistCm: number | null
  chestCm: number | null
  hipsCm: number | null
  armCm: number | null
  thighCm: number | null
  shouldersCm: number | null
}

// --- Reusable templates (created by owners / trainers, assigned to members) ---

export interface WorkoutTemplateDay {
  name: string
  exercises: WorkoutExercise[]
}

export interface WorkoutTemplate {
  id: Id
  name: string
  description: string
  level: Difficulty
  days: WorkoutTemplateDay[]
  createdAt: IsoDateTime
}

export interface NutritionTemplateMeal {
  meal: MealType
  description: string
  /** Foods that make up the meal, so members can plan and log it. Optional for text-only templates. */
  items?: FoodPortion[]
}

export interface NutritionTemplate {
  id: Id
  name: string
  description: string
  calories: number
  proteinGrams: number
  carbsGrams: number
  fatGrams: number
  meals: NutritionTemplateMeal[]
  createdAt: IsoDateTime
}

export interface TemplateAssignment {
  id: Id
  memberId: Id
  kind: 'workout' | 'nutrition'
  templateId: Id
  /** Trainer responsible, if any. */
  trainerId: Id | null
  assignedAt: IsoDateTime
}

// --- Assistant ----------------------------------------------------------------------

export interface AssistantMessage {
  id: Id
  role: 'user' | 'assistant'
  text: string
  createdAt: IsoDateTime
  /** True for predefined demonstration answers (no AI model involved). */
  isDemo: boolean
}

export interface AssistantConversation {
  id: Id
  memberId: Id
  title: string
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
  messages: AssistantMessage[]
}

/**
 * A progress photo. PRIVATE PERSONAL DATA: in the demo it exists only in memory on this
 * device (never saved to browser storage, never sent anywhere) and disappears on reload.
 */
export interface ProgressPhoto {
  id: Id
  memberId: Id
  takenOn: IsoDate
  pose: 'front' | 'side' | 'back'
  /** In-memory data URL of a downscaled copy. */
  dataUrl: string
  note: string
  /** Private storage path (real backend only). `dataUrl` then holds a short-lived signed URL. */
  storagePath?: string
}
