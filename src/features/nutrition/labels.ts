import { today } from '@/lib/clock'
import { addDays } from '@/lib/dates'
import { formatDate, formatNumber } from '@/lib/format'
import type { Food } from '@/types/fitness'

/** "Today", "Yesterday", "Tomorrow" or a full date. */
export function dayLabel(date: string): string {
  const onDate = today()
  if (date === onDate) return 'Today'
  if (date === addDays(onDate, -1)) return 'Yesterday'
  if (date === addDays(onDate, 1)) return 'Tomorrow'
  return formatDate(date, 'long')
}

/** "1 bowl (250 g)" for one serving, "1.5 × 1 bowl (250 g)" otherwise. */
export function servingsLabel(food: Pick<Food, 'servingSize'>, servings: number): string {
  return servings === 1 ? food.servingSize : `${formatNumber(servings, { maximumFractionDigits: 2 })} × ${food.servingSize}`
}

export function kcal(value: number): string {
  return `${formatNumber(Math.round(value))} kcal`
}

export function grams(value: number): string {
  return `${formatNumber(Math.round(value))} g`
}
