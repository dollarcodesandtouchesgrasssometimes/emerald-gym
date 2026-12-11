import { addMacros, ageOn, fitsDiet, MEAL_TYPES, scaleFood, totalPortions, type Macros } from '@/domain/nutrition'
import { createErrors, isBlank } from '@/domain/validation'
import { nowIso, today } from '@/lib/clock'
import { addDays } from '@/lib/dates'
import type { Id, IsoDate } from '@/types/common'
import type { FitnessProfile, Food, FoodPortion, MealType, NutritionLogEntry, NutritionTargets, NutritionTemplate, PlannedMeal, SavedMeal, WaterLogEntry } from '@/types/fitness'
import type { Gender } from '@/types/gym'
import { db, mutate, newId, type MockDatabase } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { requireMember } from './shared'

/**
 * Member nutrition: food diary, foods, saved meals, water, targets and the meal planner.
 * Every function takes the member's id and only touches that member's records.
 */

const FAST = 80

// --- Shared helpers -------------------------------------------------------------

/** Starter foods plus the member's own custom foods. */
function visibleFoods(data: MockDatabase, memberId: Id): Food[] {
  return data.foods.filter((food) => food.createdByMemberId === null || food.createdByMemberId === memberId)
}

function foodMap(data: MockDatabase, memberId: Id) {
  return new Map(visibleFoods(data, memberId).map((food) => [food.id, food]))
}

function requireFood(data: MockDatabase, memberId: Id, foodId: Id): Food {
  const food = visibleFoods(data, memberId).find((item) => item.id === foodId)
  if (!food) throw new ServiceError('That food is no longer available.')
  return food
}

function checkServings(servings: number) {
  if (!(Number.isFinite(servings) && servings > 0 && servings <= 20)) throw new ServiceError('Enter a quantity between 0.1 and 20 servings.', { servings: 'Enter 0.1 to 20 servings.' })
}

/** The diary records what was eaten, so it only accepts today or earlier. Plans go in the planner. */
function checkNotFuture(date: IsoDate) {
  if (date > today()) throw new ServiceError('You can log food and water for today or earlier. Use the meal planner for future days.')
}

/** Rounded to 2 decimals so 1/3 servings do not leak long fractions into the data. */
const roundServings = (value: number) => Math.round(value * 100) / 100

export const DEFAULT_TARGETS: Omit<NutritionTargets, 'memberId' | 'source'> = { calories: 2000, proteinGrams: 100, carbsGrams: 240, fatGrams: 65, waterMillilitres: 2500 }

function targetsFor(data: MockDatabase, memberId: Id): NutritionTargets & { isDefault: boolean } {
  const saved = data.nutritionTargets.find((target) => target.memberId === memberId)
  return saved ? { ...saved, isDefault: false } : { memberId, ...DEFAULT_TARGETS, source: 'member', isDefault: true }
}

function profileFor(data: MockDatabase, memberId: Id): FitnessProfile {
  return data.fitnessProfiles.find((profile) => profile.memberId === memberId) ?? { memberId, heightCm: null, activityLevel: 'moderate', diet: 'any', goalWeightKg: null, goalBodyFatPercent: null, goalWaistCm: null }
}

function assignedNutritionTemplate(data: MockDatabase, memberId: Id): (NutritionTemplate & { trainerName: string | null }) | null {
  const assignment = data.templateAssignments.find((item) => item.memberId === memberId && item.kind === 'nutrition')
  const template = assignment && data.nutritionTemplates.find((item) => item.id === assignment.templateId)
  if (!template) return null
  const trainer = data.trainers.find((item) => item.id === assignment.trainerId)
  return { ...template, trainerName: trainer ? `${trainer.firstName} ${trainer.lastName}` : null }
}

// --- Diary -----------------------------------------------------------------------

export interface DiaryEntry extends NutritionLogEntry {
  food: Food
  macros: Macros
}

export interface NutritionDay {
  date: IsoDate
  isToday: boolean
  isFuture: boolean
  meals: Record<MealType, { entries: DiaryEntry[]; totals: Macros }>
  totals: Macros
  targets: NutritionTargets & { isDefault: boolean }
  water: { total: number; entries: WaterLogEntry[] }
  /** Planned meals for this date, with how many of their items are already logged. */
  planned: { meal: PlannedMeal; totals: Macros; loggedItems: number }[]
}

function buildDay(data: MockDatabase, memberId: Id, date: IsoDate): NutritionDay {
  const foods = foodMap(data, memberId)
  const entries: DiaryEntry[] = data.nutritionLog
    .filter((entry) => entry.memberId === memberId && entry.date === date)
    .sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
    .flatMap((entry) => {
      const food = foods.get(entry.foodId)
      return food ? [{ ...entry, food, macros: scaleFood(food, entry.servings) }] : []
    })
  const meals = Object.fromEntries(
    MEAL_TYPES.map((meal) => {
      const list = entries.filter((entry) => entry.meal === meal)
      return [meal, { entries: list, totals: addMacros(list.map((entry) => entry.macros)) }]
    }),
  ) as NutritionDay['meals']
  const water = data.waterLog.filter((entry) => entry.memberId === memberId && entry.date === date)
  const loggedPlanItems = new Set(data.nutritionLog.filter((entry) => entry.memberId === memberId && entry.plannedItemId).map((entry) => entry.plannedItemId))
  const onDate = today()
  return {
    date,
    isToday: date === onDate,
    isFuture: date > onDate,
    meals,
    totals: addMacros(entries.map((entry) => entry.macros)),
    targets: targetsFor(data, memberId),
    water: { total: water.reduce((sum, entry) => sum + entry.millilitres, 0), entries: water },
    planned: data.plannedMeals
      .filter((meal) => meal.memberId === memberId && meal.date === date)
      .map((meal) => ({ meal, totals: totalPortions(meal.items, foods), loggedItems: meal.items.filter((item) => loggedPlanItems.has(item.id)).length })),
  }
}

export async function getNutritionDay(memberId: Id, date: IsoDate): Promise<NutritionDay> {
  const data = db()
  requireMember(data, memberId)
  return respond(buildDay(data, memberId, date))
}

/** Kept for the home screen: a day's totals, water and targets. */
export async function getDailyNutrition(memberId: Id, date: IsoDate) {
  const day = await getNutritionDay(memberId, date)
  return { date, totals: day.totals, waterMillilitres: day.water.total, targets: day.targets.isDefault ? null : day.targets, hasEntries: day.totals.calories > 0 }
}

export interface NutritionWeek {
  days: { date: IsoDate; totals: Macros; water: number; entryCount: number }[]
  targets: NutritionTargets & { isDefault: boolean }
  /** Averages over days that have at least one entry. */
  average: Macros & { water: number; loggedDays: number }
}

/** Seven days ending on `endDate`. */
export async function getNutritionWeek(memberId: Id, endDate: IsoDate): Promise<NutritionWeek> {
  const data = db()
  requireMember(data, memberId)
  const days = Array.from({ length: 7 }, (_, index) => addDays(endDate, index - 6)).map((date) => {
    const day = buildDay(data, memberId, date)
    const entryCount = Object.values(day.meals).reduce((sum, meal) => sum + meal.entries.length, 0)
    return { date, totals: day.totals, water: day.water.total, entryCount }
  })
  const logged = days.filter((day) => day.entryCount > 0)
  const divide = (value: number) => (logged.length ? value / logged.length : 0)
  const sum = addMacros(logged.map((day) => day.totals))
  return {
    days,
    targets: targetsFor(data, memberId),
    average: {
      calories: divide(sum.calories),
      proteinGrams: divide(sum.proteinGrams),
      carbsGrams: divide(sum.carbsGrams),
      fatGrams: divide(sum.fatGrams),
      water: days.reduce((total, day) => total + day.water, 0) / 7,
      loggedDays: logged.length,
    },
  }
}

export interface DiaryEntryInput {
  date: IsoDate
  meal: MealType
  foodId: Id
  servings: number
}

export function addDiaryEntry(memberId: Id, input: DiaryEntryInput): Promise<NutritionLogEntry> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    requireFood(data, memberId, input.foodId)
    checkServings(input.servings)
    checkNotFuture(input.date)
    return mutate((draft) => {
      const entry: NutritionLogEntry = { id: newId('nl'), memberId, date: input.date, meal: input.meal, foodId: input.foodId, servings: roundServings(input.servings), loggedAt: nowIso(), plannedItemId: null }
      draft.nutritionLog.push(entry)
      return entry
    })
  }, FAST)
}

function ownEntry(draft: MockDatabase, memberId: Id, entryId: Id): NutritionLogEntry {
  const entry = draft.nutritionLog.find((item) => item.id === entryId && item.memberId === memberId)
  if (!entry) throw new ServiceError('This entry no longer exists.')
  return entry
}

export function updateDiaryEntry(memberId: Id, entryId: Id, patch: { meal: MealType; servings: number }): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    checkServings(patch.servings)
    mutate((draft) => {
      const entry = ownEntry(draft, memberId, entryId)
      entry.meal = patch.meal
      entry.servings = roundServings(patch.servings)
    })
  }, FAST)
}

/** Copies an entry, e.g. "same breakfast as yesterday" or a second helping. */
export function duplicateDiaryEntry(memberId: Id, entryId: Id, target: { date: IsoDate; meal: MealType }): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    checkNotFuture(target.date)
    mutate((draft) => {
      const entry = ownEntry(draft, memberId, entryId)
      draft.nutritionLog.push({ ...entry, id: newId('nl'), date: target.date, meal: target.meal, loggedAt: nowIso(), plannedItemId: null })
    })
  }, FAST)
}

export function deleteDiaryEntry(memberId: Id, entryId: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      ownEntry(draft, memberId, entryId)
      draft.nutritionLog = draft.nutritionLog.filter((item) => item.id !== entryId)
    })
  }, FAST)
}

/** Copies a whole meal from one day to another (e.g. yesterday's breakfast to today). */
export function copyMealToDate(memberId: Id, from: { date: IsoDate; meal: MealType }, to: { date: IsoDate; meal: MealType }): Promise<number> {
  return perform(() => {
    requireMember(db(), memberId)
    checkNotFuture(to.date)
    return mutate((draft) => {
      const source = draft.nutritionLog.filter((entry) => entry.memberId === memberId && entry.date === from.date && entry.meal === from.meal)
      if (!source.length) throw new ServiceError('There is nothing logged in that meal to copy.')
      for (const entry of source) draft.nutritionLog.push({ ...entry, id: newId('nl'), date: to.date, meal: to.meal, loggedAt: nowIso(), plannedItemId: null })
      return source.length
    })
  }, FAST)
}

// --- Foods, recent foods and saved meals ------------------------------------------

export interface FoodPicker {
  foods: Food[]
  /** Most recently logged foods first. */
  recentFoodIds: Id[]
  savedMeals: (SavedMeal & { totals: Macros; isStarter: boolean })[]
  diet: FitnessProfile['diet']
}

export async function getFoodPicker(memberId: Id): Promise<FoodPicker> {
  const data = db()
  requireMember(data, memberId)
  const foods = foodMap(data, memberId)
  const recent: Id[] = []
  for (const entry of data.nutritionLog.filter((item) => item.memberId === memberId).sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))) {
    if (!recent.includes(entry.foodId) && foods.has(entry.foodId)) recent.push(entry.foodId)
    if (recent.length >= 15) break
  }
  return respond({
    foods: [...foods.values()].sort((a, b) => a.name.localeCompare(b.name)),
    recentFoodIds: recent,
    savedMeals: data.savedMeals
      .filter((meal) => meal.memberId === null || meal.memberId === memberId)
      .map((meal) => ({ ...meal, totals: totalPortions(meal.items, foods), isStarter: meal.memberId === null }))
      .sort((a, b) => Number(a.isStarter) - Number(b.isStarter) || a.name.localeCompare(b.name)),
    diet: profileFor(data, memberId).diet,
  })
}

export interface CustomFoodInput {
  name: string
  servingSize: string
  servingGrams: number | null
  calories: number
  proteinGrams: number
  carbsGrams: number
  fatGrams: number
  diet: Food['diet']
  category?: Food['category']
}

export function createCustomFood(memberId: Id, input: CustomFoodInput): Promise<Food> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    const check = createErrors()
    if (isBlank(input.name)) check.add('name', 'Enter a name.')
    else if (visibleFoods(data, memberId).some((food) => food.name.toLowerCase() === input.name.trim().toLowerCase())) check.add('name', 'A food with this name already exists.')
    if (isBlank(input.servingSize)) check.add('servingSize', 'Describe one serving, e.g. "1 bowl".')
    if (input.servingGrams !== null && !(input.servingGrams > 0 && input.servingGrams <= 2000)) check.add('servingGrams', 'Enter 1 to 2,000 g, or leave empty.')
    if (!(input.calories >= 0 && input.calories <= 3000)) check.add('calories', 'Enter 0 to 3,000 kcal.')
    for (const field of ['proteinGrams', 'carbsGrams', 'fatGrams'] as const) {
      if (!(input[field] >= 0 && input[field] <= 300)) check.add(field, 'Enter 0 to 300 g.')
    }
    if (check.ok) {
      const fromMacros = input.proteinGrams * 4 + input.carbsGrams * 4 + input.fatGrams * 9
      if (fromMacros > input.calories * 1.25 + 20) check.add('calories', `The macros add up to about ${Math.round(fromMacros)} kcal. Check the numbers.`)
    }
    if (!check.ok) throw new ServiceError('Please fix the highlighted fields.', check.errors)
    return mutate((draft) => {
      const food: Food = { id: newId('food'), name: input.name.trim(), cuisine: 'international', category: input.category ?? 'other', servingSize: input.servingSize.trim(), servingGrams: input.servingGrams, calories: input.calories, proteinGrams: input.proteinGrams, carbsGrams: input.carbsGrams, fatGrams: input.fatGrams, diet: input.diet, createdByMemberId: memberId }
      draft.foods.push(food)
      return food
    })
  })
}

export function deleteCustomFood(memberId: Id, foodId: Id): Promise<void> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    if (!data.foods.some((food) => food.id === foodId && food.createdByMemberId === memberId)) throw new ServiceError('You can only delete foods you created.')
    if (data.nutritionLog.some((entry) => entry.foodId === foodId) || data.plannedMeals.some((meal) => meal.items.some((item) => item.foodId === foodId))) {
      throw new ServiceError('This food is used in your diary or meal plan, so it is kept.')
    }
    mutate((draft) => {
      draft.foods = draft.foods.filter((food) => food.id !== foodId)
      draft.savedMeals = draft.savedMeals.map((meal) => (meal.memberId === memberId ? { ...meal, items: meal.items.filter((item) => item.foodId !== foodId) } : meal))
    })
  })
}

function checkPortions(data: MockDatabase, memberId: Id, items: FoodPortion[]) {
  if (!items.length) throw new ServiceError('Add at least one food.')
  for (const item of items) {
    requireFood(data, memberId, item.foodId)
    checkServings(item.servings)
  }
}

export function saveMeal(memberId: Id, input: { name: string; meal: MealType | null; items: FoodPortion[] }): Promise<SavedMeal> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    if (isBlank(input.name)) throw new ServiceError('Name the meal.', { name: 'Name the meal.' })
    checkPortions(data, memberId, input.items)
    return mutate((draft) => {
      const meal: SavedMeal = { id: newId('sm'), memberId, name: input.name.trim(), meal: input.meal, items: input.items.map((item) => ({ foodId: item.foodId, servings: roundServings(item.servings) })), createdAt: nowIso() }
      draft.savedMeals.push(meal)
      return meal
    })
  })
}

/** Saves what is logged in one meal of a day as a reusable meal. */
export function saveMealFromDiary(memberId: Id, date: IsoDate, meal: MealType, name: string): Promise<SavedMeal> {
  const items = db().nutritionLog.filter((entry) => entry.memberId === memberId && entry.date === date && entry.meal === meal).map((entry) => ({ foodId: entry.foodId, servings: entry.servings }))
  return saveMeal(memberId, { name, meal, items })
}

export function deleteSavedMeal(memberId: Id, savedMealId: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      if (!draft.savedMeals.some((meal) => meal.id === savedMealId && meal.memberId === memberId)) throw new ServiceError('You can only delete your own saved meals.')
      draft.savedMeals = draft.savedMeals.filter((meal) => meal.id !== savedMealId)
    })
  })
}

/** Logs every food of a saved meal (own or starter template). */
export function logSavedMeal(memberId: Id, savedMealId: Id, target: { date: IsoDate; meal: MealType }, servingsFactor = 1): Promise<number> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    const saved = data.savedMeals.find((meal) => meal.id === savedMealId && (meal.memberId === null || meal.memberId === memberId))
    if (!saved) throw new ServiceError('This saved meal no longer exists.')
    checkNotFuture(target.date)
    checkPortions(data, memberId, saved.items)
    return mutate((draft) => {
      for (const item of saved.items) {
        draft.nutritionLog.push({ id: newId('nl'), memberId, date: target.date, meal: target.meal, foodId: item.foodId, servings: roundServings(item.servings * servingsFactor), loggedAt: nowIso(), plannedItemId: null })
      }
      return saved.items.length
    })
  }, FAST)
}

// --- Water -----------------------------------------------------------------------------

export function addWater(memberId: Id, date: IsoDate, millilitres: number): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    if (!(millilitres > 0 && millilitres <= 2000)) throw new ServiceError('Enter 1 to 2,000 ml.')
    checkNotFuture(date)
    mutate((draft) => {
      draft.waterLog.push({ id: newId('w'), memberId, date, millilitres: Math.round(millilitres) })
    })
  }, FAST)
}

export function deleteWater(memberId: Id, entryId: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      if (!draft.waterLog.some((entry) => entry.id === entryId && entry.memberId === memberId)) throw new ServiceError('This entry no longer exists.')
      draft.waterLog = draft.waterLog.filter((entry) => entry.id !== entryId)
    })
  }, FAST)
}

// --- Targets and profile ---------------------------------------------------------------

export interface NutritionSettings {
  targets: NutritionTargets & { isDefault: boolean }
  profile: FitnessProfile
  /** For the energy calculator. */
  body: { gender: Gender; ageYears: number; latestWeightKg: number | null }
  trainerPlan: (NutritionTemplate & { trainerName: string | null }) | null
}

export async function getNutritionSettings(memberId: Id): Promise<NutritionSettings> {
  const data = db()
  const member = requireMember(data, memberId)
  const latest = data.bodyMeasurements.filter((entry) => entry.memberId === memberId && entry.weightKg !== null).sort((a, b) => b.measuredOn.localeCompare(a.measuredOn))[0]
  return respond({
    targets: targetsFor(data, memberId),
    profile: profileFor(data, memberId),
    body: { gender: member.gender, ageYears: ageOn(member.dateOfBirth, today()), latestWeightKg: latest?.weightKg ?? null },
    trainerPlan: assignedNutritionTemplate(data, memberId),
  })
}

export type TargetsInput = Omit<NutritionTargets, 'memberId'>

/**
 * Members set their own targets. The limits keep obvious typos and extreme values out;
 * very low targets need a professional's supervision, so they are refused here.
 */
export function saveNutritionTargets(memberId: Id, input: TargetsInput): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    const check = createErrors()
    if (!(input.calories >= 1200 && input.calories <= 5000)) check.add('calories', 'Choose 1,200 to 5,000 kcal. For lower targets, work with a doctor or dietitian.')
    if (!(input.proteinGrams >= 20 && input.proteinGrams <= 300)) check.add('proteinGrams', 'Enter 20 to 300 g.')
    if (!(input.carbsGrams >= 0 && input.carbsGrams <= 700)) check.add('carbsGrams', 'Enter 0 to 700 g.')
    if (!(input.fatGrams >= 20 && input.fatGrams <= 250)) check.add('fatGrams', 'Enter 20 to 250 g.')
    if (!(input.waterMillilitres >= 1000 && input.waterMillilitres <= 6000)) check.add('waterMillilitres', 'Enter 1,000 to 6,000 ml.')
    if (check.ok) {
      const macroCalories = input.proteinGrams * 4 + input.carbsGrams * 4 + input.fatGrams * 9
      if (Math.abs(macroCalories - input.calories) > input.calories * 0.15) check.add('calories', `Your macros add up to about ${Math.round(macroCalories)} kcal. Keep them within 15% of the calorie target.`)
    }
    if (!check.ok) throw new ServiceError('Please fix the highlighted fields.', check.errors)
    mutate((draft) => {
      draft.nutritionTargets = [...draft.nutritionTargets.filter((target) => target.memberId !== memberId), { memberId, ...input }]
    })
  })
}

export function updateWaterGoal(memberId: Id, millilitres: number): Promise<void> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    if (!(millilitres >= 1000 && millilitres <= 6000)) throw new ServiceError('Choose a goal between 1,000 and 6,000 ml.', { waterMillilitres: 'Enter 1,000 to 6,000 ml.' })
    const current = targetsFor(data, memberId)
    mutate((draft) => {
      const { isDefault: _ignored, ...rest } = current
      draft.nutritionTargets = [...draft.nutritionTargets.filter((target) => target.memberId !== memberId), { ...rest, waterMillilitres: Math.round(millilitres) }]
    })
  }, FAST)
}

export function updateFitnessProfile(memberId: Id, patch: Partial<Omit<FitnessProfile, 'memberId'>>): Promise<FitnessProfile> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    const check = createErrors()
    if (patch.heightCm !== undefined && patch.heightCm !== null && !(patch.heightCm >= 100 && patch.heightCm <= 250)) check.add('heightCm', 'Enter a height between 100 and 250 cm.')
    if (patch.goalWeightKg !== undefined && patch.goalWeightKg !== null && !(patch.goalWeightKg >= 30 && patch.goalWeightKg <= 250)) check.add('goalWeightKg', 'Enter a goal between 30 and 250 kg.')
    if (patch.goalBodyFatPercent !== undefined && patch.goalBodyFatPercent !== null && !(patch.goalBodyFatPercent >= 5 && patch.goalBodyFatPercent <= 50)) check.add('goalBodyFatPercent', 'Enter 5 to 50%.')
    if (patch.goalWaistCm !== undefined && patch.goalWaistCm !== null && !(patch.goalWaistCm >= 40 && patch.goalWaistCm <= 200)) check.add('goalWaistCm', 'Enter 40 to 200 cm.')
    if (!check.ok) throw new ServiceError('Please fix the highlighted fields.', check.errors)
    return mutate((draft) => {
      const next = { ...profileFor(draft, memberId), ...patch, memberId }
      draft.fitnessProfiles = [...draft.fitnessProfiles.filter((profile) => profile.memberId !== memberId), next]
      return next
    })
  })
}

/** Copies the trainer's plan targets into the member's own targets. */
export function useTrainerTargets(memberId: Id): Promise<void> {
  const data = db()
  const plan = assignedNutritionTemplate(data, memberId)
  if (!plan) return Promise.reject(new ServiceError('No trainer nutrition plan is assigned to you.'))
  const current = targetsFor(data, memberId)
  return saveNutritionTargets(memberId, { calories: plan.calories, proteinGrams: plan.proteinGrams, carbsGrams: plan.carbsGrams, fatGrams: plan.fatGrams, waterMillilitres: current.waterMillilitres, source: 'trainer' })
}

// --- Meal planner -------------------------------------------------------------------------

export interface PlannedMealView extends PlannedMeal {
  totals: Macros
  foods: (PlannedMeal['items'][number] & { food: Food | null; isLogged: boolean })[]
  isFullyLogged: boolean
}

export interface MealPlanWeek {
  dates: IsoDate[]
  days: { date: IsoDate; meals: PlannedMealView[]; totals: Macros }[]
  targets: NutritionTargets & { isDefault: boolean }
  trainerPlan: (NutritionTemplate & { trainerName: string | null; totals: Macros | null }) | null
  /** Illustrative gym templates with foods, which the member can plan from. */
  templates: (NutritionTemplate & { totals: Macros })[]
  diet: FitnessProfile['diet']
}

export async function getMealPlanWeek(memberId: Id, weekStart: IsoDate): Promise<MealPlanWeek> {
  const data = db()
  requireMember(data, memberId)
  const foods = foodMap(data, memberId)
  const logged = new Set(data.nutritionLog.filter((entry) => entry.memberId === memberId && entry.plannedItemId).map((entry) => entry.plannedItemId))
  const dates = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
  const trainer = assignedNutritionTemplate(data, memberId)
  const trainerItems = trainer?.meals.flatMap((meal) => meal.items ?? []) ?? []
  return respond({
    dates,
    days: dates.map((date) => {
      const meals = data.plannedMeals
        .filter((meal) => meal.memberId === memberId && meal.date === date)
        .sort((a, b) => MEAL_TYPES.indexOf(a.meal) - MEAL_TYPES.indexOf(b.meal))
        .map((meal) => {
          const items = meal.items.map((item) => ({ ...item, food: foods.get(item.foodId) ?? null, isLogged: logged.has(item.id) }))
          return { ...meal, totals: totalPortions(meal.items, foods), foods: items, isFullyLogged: items.length > 0 && items.every((item) => item.isLogged) }
        })
      return { date, meals, totals: addMacros(meals.map((meal) => meal.totals)) }
    }),
    targets: targetsFor(data, memberId),
    trainerPlan: trainer ? { ...trainer, totals: trainerItems.length ? totalPortions(trainerItems, foods) : null } : null,
    templates: data.nutritionTemplates.flatMap((template) => {
      const items = template.meals.flatMap((meal) => meal.items ?? [])
      return items.length ? [{ ...template, totals: totalPortions(items, foods) }] : []
    }),
    diet: profileFor(data, memberId).diet,
  })
}

function ownPlannedMeal(draft: MockDatabase, memberId: Id, plannedMealId: Id): PlannedMeal {
  const meal = draft.plannedMeals.find((item) => item.id === plannedMealId && item.memberId === memberId)
  if (!meal) throw new ServiceError('This planned meal no longer exists.')
  return meal
}

export interface PlannedMealInput {
  date: IsoDate
  meal: MealType
  name: string
  items: FoodPortion[]
}

export function savePlannedMeal(memberId: Id, input: PlannedMealInput, plannedMealId?: Id): Promise<PlannedMeal> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    checkPortions(data, memberId, input.items)
    return mutate((draft) => {
      const name = input.name.trim() || 'Planned meal'
      if (plannedMealId) {
        const meal = ownPlannedMeal(draft, memberId, plannedMealId)
        // Keep ids of items that stay the same, so already-logged items stay marked as logged.
        const previous = [...meal.items]
        meal.items = input.items.map((item) => {
          const index = previous.findIndex((old) => old.foodId === item.foodId)
          const kept = index >= 0 ? previous.splice(index, 1)[0] : null
          return { id: kept?.id ?? newId('pi'), foodId: item.foodId, servings: roundServings(item.servings) }
        })
        meal.name = name
        meal.meal = input.meal
        meal.date = input.date
        return meal
      }
      const meal: PlannedMeal = { id: newId('pm'), memberId, date: input.date, meal: input.meal, name, source: 'member', items: input.items.map((item) => ({ id: newId('pi'), foodId: item.foodId, servings: roundServings(item.servings) })) }
      draft.plannedMeals.push(meal)
      return meal
    })
  }, FAST)
}

export function deletePlannedMeal(memberId: Id, plannedMealId: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      ownPlannedMeal(draft, memberId, plannedMealId)
      draft.plannedMeals = draft.plannedMeals.filter((meal) => meal.id !== plannedMealId)
    })
  }, FAST)
}

/** Copies a planned meal to other days. The copies are new plans (never pre-logged). */
export function copyPlannedMeal(memberId: Id, plannedMealId: Id, dates: IsoDate[]): Promise<number> {
  return perform(() => {
    requireMember(db(), memberId)
    if (!dates.length) throw new ServiceError('Choose at least one day.')
    return mutate((draft) => {
      const meal = ownPlannedMeal(draft, memberId, plannedMealId)
      for (const date of dates) {
        draft.plannedMeals.push({ ...meal, id: newId('pm'), date, source: 'member', items: meal.items.map((item) => ({ ...item, id: newId('pi') })) })
      }
      return dates.length
    })
  }, FAST)
}

/** Copies every planned meal of one day to other days. */
export function copyPlannedDay(memberId: Id, fromDate: IsoDate, dates: IsoDate[]): Promise<number> {
  return perform(() => {
    requireMember(db(), memberId)
    if (!dates.length) throw new ServiceError('Choose at least one day.')
    return mutate((draft) => {
      const source = draft.plannedMeals.filter((meal) => meal.memberId === memberId && meal.date === fromDate)
      if (!source.length) throw new ServiceError('Nothing is planned on that day.')
      for (const date of dates) {
        for (const meal of source) draft.plannedMeals.push({ ...meal, id: newId('pm'), date, source: 'member', items: meal.items.map((item) => ({ ...item, id: newId('pi') })) })
      }
      return source.length * dates.length
    })
  }, FAST)
}

/**
 * Copies planned meals into the food diary. Every planned item is logged at most once
 * (tracked by `plannedItemId`), so tapping "Log" twice never doubles the calories.
 */
export function logPlannedMeals(memberId: Id, plannedMealIds: Id[]): Promise<{ added: number; skipped: number }> {
  return perform(() => {
    requireMember(db(), memberId)
    return mutate((draft) => {
      let added = 0
      let skipped = 0
      const alreadyLogged = new Set(draft.nutritionLog.filter((entry) => entry.memberId === memberId && entry.plannedItemId).map((entry) => entry.plannedItemId))
      for (const id of plannedMealIds) {
        const meal = ownPlannedMeal(draft, memberId, id)
        if (meal.date > today()) throw new ServiceError('You can log a planned meal on its day or later, once you have eaten it.')
        for (const item of meal.items) {
          if (alreadyLogged.has(item.id)) {
            skipped += 1
            continue
          }
          draft.nutritionLog.push({ id: newId('nl'), memberId, date: meal.date, meal: meal.meal, foodId: item.foodId, servings: item.servings, loggedAt: nowIso(), plannedItemId: item.id })
          alreadyLogged.add(item.id)
          added += 1
        }
      }
      return { added, skipped }
    })
  }, FAST)
}

/** Fills empty meal slots of the given days with the trainer's plan. Existing plans are kept. */
/**
 * Fills empty meal slots on the given dates from a nutrition template: the trainer's
 * assigned plan by default, or any gym template the member picks. Planned meals that
 * already exist are kept.
 */
export function applyTrainerPlan(memberId: Id, dates: IsoDate[], templateId?: Id): Promise<number> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    const assigned = assignedNutritionTemplate(data, memberId)
    const plan = templateId ? data.nutritionTemplates.find((item) => item.id === templateId) : assigned
    if (!plan) throw new ServiceError(templateId ? 'This template no longer exists.' : 'No trainer nutrition plan is assigned to you.')
    if (dates.some((date) => date < today())) throw new ServiceError('Templates can only fill today and later days.')
    const source = plan.id === assigned?.id ? 'trainer' : 'member'
    const meals = plan.meals.filter((meal) => meal.items?.length)
    if (!meals.length) throw new ServiceError('Your trainer’s plan has no foods to plan with yet. Ask them to add foods.')
    return mutate((draft) => {
      let added = 0
      for (const date of dates) {
        for (const meal of meals) {
          if (draft.plannedMeals.some((item) => item.memberId === memberId && item.date === date && item.meal === meal.meal)) continue
          draft.plannedMeals.push({ id: newId('pm'), memberId, date, meal: meal.meal, name: meal.description, source, items: (meal.items ?? []).map((item) => ({ id: newId('pi'), ...item })) })
          added += 1
        }
      }
      return added
    })
  })
}

/** Whether a food matches the member's dietary preference (for filters and warnings). */
export { fitsDiet }
