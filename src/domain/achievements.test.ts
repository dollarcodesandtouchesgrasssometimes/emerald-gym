import { describe, expect, it } from 'vitest'
import { computeAchievements, weeklyStreak } from './achievements'

const today = '2026-12-12'

describe('weeklyStreak', () => {
  it('counts consecutive rolling weeks with activity', () => {
    expect(weeklyStreak(['2026-12-12', '2026-12-04', '2026-11-28'], today)).toBe(3)
  })
  it('keeps the streak alive when this week is still empty', () => {
    expect(weeklyStreak(['2026-12-04', '2026-11-28'], today)).toBe(2)
  })
  it('breaks after a full empty week', () => {
    expect(weeklyStreak(['2026-12-12', '2026-11-20'], today)).toBe(1)
    expect(weeklyStreak([], today)).toBe(0)
  })
})

describe('computeAchievements', () => {
  const result = computeAchievements({
    today,
    visitDates: ['2026-12-12', '2026-12-12', '2026-12-10', '2026-11-30', '2026-12-13'],
    workoutDates: ['2026-12-11', '2026-11-02'],
    recordCount: 1,
  })
  it('counts each visit day once and ignores future dates', () => {
    expect(result.totals.visits).toBe(3)
    expect(result.goals.find((goal) => goal.id === 'visits')?.value).toBe(2)
  })
  it('awards badges by their rule only', () => {
    const earned = result.badges.filter((badge) => badge.earned).map((badge) => badge.id)
    expect(earned).toEqual(['first-visit', 'first-workout', 'first-record'])
  })
  it('counts this month’s workouts toward the goal', () => {
    expect(result.goals.find((goal) => goal.id === 'workouts')?.value).toBe(1)
  })
})
