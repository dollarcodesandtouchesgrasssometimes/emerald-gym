import type { ActivityLevel, DietType, Food, FoodCategory, FoodPortion, MealType } from '@/types/fitness'

/** Pure nutrition maths. No React and no data access. */

export interface Macros {
  calories: number
  proteinGrams: number
  carbsGrams: number
  fatGrams: number
}

export const ZERO_MACROS: Macros = { calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 }

export const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'snack', 'dinner']
export const mealLabels: Record<MealType, string> = { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snacks', dinner: 'Dinner' }

export const dietLabels: Record<DietType | 'any', string> = {
  any: 'No preference',
  vegan: 'Vegan',
  vegetarian: 'Vegetarian',
  eggetarian: 'Vegetarian + eggs',
  non_vegetarian: 'Non-vegetarian',
}

const DIET_ORDER: DietType[] = ['vegan', 'vegetarian', 'eggetarian', 'non_vegetarian']

/** Whether a food fits a diet: a vegetarian can eat vegan food, and so on. */
export function fitsDiet(food: Pick<Food, 'diet'>, diet: DietType | 'any'): boolean {
  return diet === 'any' || DIET_ORDER.indexOf(food.diet) <= DIET_ORDER.indexOf(diet)
}

/** Macros for a number of servings of one food. */
export function scaleFood(food: Macros, servings: number): Macros {
  return {
    calories: food.calories * servings,
    proteinGrams: food.proteinGrams * servings,
    carbsGrams: food.carbsGrams * servings,
    fatGrams: food.fatGrams * servings,
  }
}

export function addMacros(values: Macros[]): Macros {
  return values.reduce(
    (sum, value) => ({
      calories: sum.calories + value.calories,
      proteinGrams: sum.proteinGrams + value.proteinGrams,
      carbsGrams: sum.carbsGrams + value.carbsGrams,
      fatGrams: sum.fatGrams + value.fatGrams,
    }),
    ZERO_MACROS,
  )
}

/** Totals for a list of portions; portions whose food is missing count as zero. */
export function totalPortions(portions: FoodPortion[], foodsById: Map<string, Food>): Macros {
  return addMacros(portions.flatMap(({ foodId, servings }) => {
    const food = foodsById.get(foodId)
    return food ? [scaleFood(food, servings)] : []
  }))
}

// --- Energy estimates -----------------------------------------------------------

export type BmrSex = 'female' | 'male' | 'unspecified'

/**
 * Activity multipliers commonly used with Mifflin-St Jeor to estimate total daily energy
 * expenditure (TDEE). They are population averages, not measurements.
 */
export const activityLevels: Record<ActivityLevel, { label: string; description: string; factor: number }> = {
  sedentary: { label: 'Sedentary', description: 'Desk job, little exercise', factor: 1.2 },
  light: { label: 'Lightly active', description: 'Exercise 1–3 days a week', factor: 1.375 },
  moderate: { label: 'Moderately active', description: 'Exercise 3–5 days a week', factor: 1.55 },
  active: { label: 'Very active', description: 'Hard exercise 6–7 days a week', factor: 1.725 },
  very_active: { label: 'Extra active', description: 'Physical job plus daily training', factor: 1.9 },
}

/**
 * Basal metabolic rate with the Mifflin-St Jeor equation (Mifflin et al., 1990):
 *   10 × weight(kg) + 6.25 × height(cm) − 5 × age(years) + s
 * where s = +5 for men and −161 for women. For "unspecified" we use the midpoint (−78),
 * and the screen says so. Result in kcal/day.
 */
export function mifflinStJeorBmr(input: { weightKg: number; heightCm: number; ageYears: number; sex: BmrSex }): number {
  const constant = input.sex === 'male' ? 5 : input.sex === 'female' ? -161 : -78
  return 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.ageYears + constant
}

export type CalorieGoal = 'lose' | 'maintain' | 'gain'

export const calorieGoals: Record<CalorieGoal, { label: string; adjustment: number; description: string }> = {
  lose: { label: 'Lose weight gradually', adjustment: -0.15, description: 'About 15% below maintenance' },
  maintain: { label: 'Maintain', adjustment: 0, description: 'Around maintenance' },
  gain: { label: 'Gain gradually', adjustment: 0.1, description: 'About 10% above maintenance' },
}

/** Lowest daily target the app will suggest. Going lower should be supervised by a professional. */
export function calorieFloor(sex: BmrSex): number {
  return sex === 'male' ? 1500 : 1200
}

export interface EnergyEstimate {
  bmr: number
  tdee: number
  suggested: number
  /** True when the suggestion was raised to the safe floor. */
  isFloored: boolean
  macros: Omit<Macros, 'calories'>
}

/**
 * Estimates BMR and TDEE and suggests a moderate target. Never suggests below the floor
 * or more than a 15% deficit. Protein 1.6 g/kg (within commonly cited 1.2–2.0 g/kg for
 * active adults), fat 27% of calories, the rest carbohydrate.
 */
export function estimateEnergy(input: { weightKg: number; heightCm: number; ageYears: number; sex: BmrSex; activity: ActivityLevel; goal: CalorieGoal }): EnergyEstimate {
  const bmr = mifflinStJeorBmr(input)
  const tdee = bmr * activityLevels[input.activity].factor
  const raw = tdee * (1 + calorieGoals[input.goal].adjustment)
  const floor = calorieFloor(input.sex)
  const suggested = Math.round(Math.max(raw, floor) / 10) * 10
  const proteinGrams = Math.round(input.weightKg * 1.6)
  const fatGrams = Math.round((suggested * 0.27) / 9)
  const carbsGrams = Math.max(0, Math.round((suggested - proteinGrams * 4 - fatGrams * 9) / 4))
  return { bmr: Math.round(bmr), tdee: Math.round(tdee), suggested, isFloored: raw < floor, macros: { proteinGrams, carbsGrams, fatGrams } }
}

/** Whole years between a birth date and a date, both 'YYYY-MM-DD'. */
export function ageOn(dateOfBirth: string, onDate: string): number {
  const [by, bm, bd] = dateOfBirth.split('-').map(Number)
  const [y, m, d] = onDate.split('-').map(Number)
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0)
}

export const foodCategoryLabels: Record<FoodCategory, string> = {
  grains: 'Grains & cereals',
  pulses: 'Dal & pulses',
  dairy: 'Dairy',
  eggs_meat_fish: 'Eggs, meat & fish',
  protein: 'Protein-rich',
  vegetables: 'Vegetables',
  fruits: 'Fruits',
  nuts_seeds: 'Nuts & seeds',
  meals: 'Meals',
  snacks: 'Snacks',
  beverages: 'Beverages',
  other: 'Other',
}
