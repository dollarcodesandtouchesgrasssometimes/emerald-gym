import { describe, expect, it } from 'vitest'
import type { Food } from '@/types/fitness'
import { addMacros, ageOn, estimateEnergy, fitsDiet, mifflinStJeorBmr, scaleFood, totalPortions } from './nutrition'

const food = (id: string, calories: number, protein: number, carbs: number, fat: number, diet: Food['diet'] = 'vegan'): Food => ({
  id, name: id, cuisine: 'indian', category: 'other', servingSize: '1', servingGrams: 100, calories, proteinGrams: protein, carbsGrams: carbs, fatGrams: fat, diet, createdByMemberId: null,
})

describe('serving and macro maths', () => {
  it('scales a food by servings, including fractions', () => {
    expect(scaleFood(food('a', 200, 10, 30, 5), 1.5)).toEqual({ calories: 300, proteinGrams: 15, carbsGrams: 45, fatGrams: 7.5 })
    expect(scaleFood(food('a', 200, 10, 30, 5), 0)).toEqual({ calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 })
  })

  it('adds macros and treats an empty list as zero', () => {
    expect(addMacros([])).toEqual({ calories: 0, proteinGrams: 0, carbsGrams: 0, fatGrams: 0 })
    expect(addMacros([{ calories: 100, proteinGrams: 1, carbsGrams: 2, fatGrams: 3 }, { calories: 50, proteinGrams: 1, carbsGrams: 1, fatGrams: 1 }])).toEqual({ calories: 150, proteinGrams: 2, carbsGrams: 3, fatGrams: 4 })
  })

  it('totals portions and ignores foods that no longer exist', () => {
    const foods = new Map([['rice', food('rice', 200, 4, 45, 0.5)], ['dal', food('dal', 150, 9, 20, 3)]])
    expect(totalPortions([{ foodId: 'rice', servings: 2 }, { foodId: 'dal', servings: 1 }, { foodId: 'gone', servings: 3 }], foods)).toEqual({ calories: 550, proteinGrams: 17, carbsGrams: 110, fatGrams: 4 })
  })
})

describe('dietary preference', () => {
  it('lets less restrictive diets eat more restrictive foods', () => {
    expect(fitsDiet(food('tofu', 1, 1, 1, 1, 'vegan'), 'vegetarian')).toBe(true)
    expect(fitsDiet(food('egg', 1, 1, 1, 1, 'eggetarian'), 'vegetarian')).toBe(false)
    expect(fitsDiet(food('chicken', 1, 1, 1, 1, 'non_vegetarian'), 'any')).toBe(true)
  })
})

describe('energy estimate (Mifflin-St Jeor)', () => {
  it('matches the published equation', () => {
    // 10×70 + 6.25×165 − 5×30 − 161 = 1420.25
    expect(mifflinStJeorBmr({ weightKg: 70, heightCm: 165, ageYears: 30, sex: 'female' })).toBeCloseTo(1420.25)
    expect(mifflinStJeorBmr({ weightKg: 80, heightCm: 180, ageYears: 30, sex: 'male' })).toBeCloseTo(1780)
  })

  it('applies the activity factor and a moderate deficit', () => {
    const estimate = estimateEnergy({ weightKg: 70, heightCm: 165, ageYears: 30, sex: 'female', activity: 'moderate', goal: 'lose' })
    expect(estimate.tdee).toBe(Math.round(1420.25 * 1.55))
    expect(estimate.suggested).toBe(Math.round((1420.25 * 1.55 * 0.85) / 10) * 10)
    expect(estimate.macros.proteinGrams).toBe(112)
  })

  it('never suggests below the safe floor', () => {
    const estimate = estimateEnergy({ weightKg: 40, heightCm: 145, ageYears: 70, sex: 'female', activity: 'sedentary', goal: 'lose' })
    expect(estimate.suggested).toBe(1200)
    expect(estimate.isFloored).toBe(true)
  })

  it('counts age in whole years', () => {
    expect(ageOn('1996-12-11', '2026-12-10')).toBe(29)
    expect(ageOn('1996-12-10', '2026-12-10')).toBe(30)
  })
})
