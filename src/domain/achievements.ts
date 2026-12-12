import { addDays, monthKey } from '@/lib/dates'
import type { IsoDate } from '@/types/common'

/**
 * Streaks, monthly goals and badges, computed only from real activity: gym visits
 * (check-ins), finished workouts and personal records. No leaderboards, no comparison with
 * other members, no health or wearable metrics.
 *
 * Rules (shown to members on the home screen):
 * - A weekly streak counts rolling 7-day windows with at least one visit (or one finished
 *   workout), ending today. If this week has none yet, the streak still counts from last
 *   week, so it only breaks after a full empty week.
 * - Monthly goals: 12 visits and 12 workouts per calendar month (about three a week).
 * - Badges are earned once and never expire.
 */

export const MONTHLY_GOALS = { visits: 12, workouts: 12 } as const

export interface ActivityInput {
  today: IsoDate
  /** One entry per check-in (duplicates on the same day are fine). */
  visitDates: IsoDate[]
  /** One entry per finished workout. */
  workoutDates: IsoDate[]
  /** Exercises that have a personal record. */
  recordCount: number
}

export type BadgeMetric = 'visits' | 'workouts' | 'records' | 'visitStreak'

export interface BadgeRule {
  id: string
  label: string
  description: string
  metric: BadgeMetric
  target: number
}

export const BADGES: readonly BadgeRule[] = [
  { id: 'first-visit', label: 'First check-in', description: 'Checked in at the gym for the first time.', metric: 'visits', target: 1 },
  { id: 'first-workout', label: 'First session', description: 'Logged your first workout.', metric: 'workouts', target: 1 },
  { id: 'first-record', label: 'New best', description: 'Set your first personal record.', metric: 'records', target: 1 },
  { id: 'streak-4', label: 'Four weeks strong', description: 'Visited the gym four weeks in a row.', metric: 'visitStreak', target: 4 },
  { id: 'workouts-10', label: 'Ten sessions', description: 'Logged ten workouts.', metric: 'workouts', target: 10 },
  { id: 'visits-25', label: 'Regular', description: 'Checked in on 25 different days.', metric: 'visits', target: 25 },
  { id: 'records-5', label: 'Record hunter', description: 'Personal records on five exercises.', metric: 'records', target: 5 },
  { id: 'streak-12', label: 'Quarter streak', description: 'Visited the gym twelve weeks in a row.', metric: 'visitStreak', target: 12 },
  { id: 'workouts-50', label: 'Fifty sessions', description: 'Logged fifty workouts.', metric: 'workouts', target: 50 },
  { id: 'visits-100', label: 'Centurion', description: 'Checked in on 100 different days.', metric: 'visits', target: 100 },
]

/** Consecutive rolling weeks (ending today, or last week if this week is still empty) with activity. */
export function weeklyStreak(dates: Iterable<IsoDate>, today: IsoDate, maxWeeks = 104): number {
  const days = new Set(dates)
  const hasActivity = (end: IsoDate) => Array.from({ length: 7 }, (_, index) => addDays(end, -index)).some((date) => days.has(date))
  let cursor = hasActivity(today) ? today : addDays(today, -7)
  let streak = 0
  while (streak < maxWeeks && hasActivity(cursor)) {
    streak += 1
    cursor = addDays(cursor, -7)
  }
  return streak
}

export interface Achievements {
  visitStreak: number
  workoutStreak: number
  goals: { id: 'visits' | 'workouts'; label: string; value: number; target: number }[]
  badges: (BadgeRule & { earned: boolean; value: number })[]
  totals: Record<BadgeMetric, number>
}

export function computeAchievements(input: ActivityInput): Achievements {
  const month = monthKey(input.today)
  const visitDays = new Set(input.visitDates.filter((date) => date <= input.today))
  const visitStreak = weeklyStreak(visitDays, input.today)
  const totals: Record<BadgeMetric, number> = {
    visits: visitDays.size,
    workouts: input.workoutDates.filter((date) => date <= input.today).length,
    records: input.recordCount,
    visitStreak,
  }
  return {
    visitStreak,
    workoutStreak: weeklyStreak(input.workoutDates, input.today),
    goals: [
      { id: 'visits', label: 'Gym visits', value: [...visitDays].filter((date) => monthKey(date) === month).length, target: MONTHLY_GOALS.visits },
      { id: 'workouts', label: 'Workouts logged', value: input.workoutDates.filter((date) => monthKey(date) === month && date <= input.today).length, target: MONTHLY_GOALS.workouts },
    ],
    badges: BADGES.map((badge) => ({ ...badge, value: totals[badge.metric], earned: totals[badge.metric] >= badge.target })),
    totals,
  }
}
