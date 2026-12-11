import { formatNumber } from '@/lib/format'
import { formatWeight, type WeightUnit } from '@/lib/units'
import type { SessionSet } from '@/types/fitness'

export const weekdayShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** "60 kg × 8", "12 reps", "20 min". */
export function setLabel(set: Pick<SessionSet, 'reps' | 'weightKg' | 'durationMinutes'>, unit: WeightUnit): string {
  if (set.durationMinutes) return `${formatNumber(set.durationMinutes)} min`
  if (set.weightKg) return `${formatWeight(set.weightKg, unit)} × ${set.reps ?? 0}`
  return `${set.reps ?? 0} reps`
}

export function minutesLabel(minutes: number | null): string {
  if (minutes === null) return 'In progress'
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`
}
