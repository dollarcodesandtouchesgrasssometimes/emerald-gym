import { describe, expect, it } from 'vitest'
import type { WorkoutSession } from '@/types/fitness'
import { completedSetCount, estimatedOneRepMax, exerciseCategory, personalRecords, sessionVolume } from './workouts'

const session = (id: string, completedAt: string | null, sets: { weightKg: number | null; reps: number | null; completed: boolean }[]): WorkoutSession => ({
  id, memberId: 'm', routineId: null, name: 'Test', startedAt: '2026-12-01T10:00:00+05:30', completedAt, notes: '',
  exercises: [{ exerciseId: 'squat', restSeconds: 60, sets: sets.map((set, index) => ({ id: `${id}-${index}`, durationMinutes: null, ...set })) }],
} as WorkoutSession)

describe('workout statistics', () => {
  it('estimates 1RM with Epley only for 1–10 reps', () => {
    expect(estimatedOneRepMax(100, 1)).toBe(100)
    expect(estimatedOneRepMax(100, 6)).toBeCloseTo(120)
    expect(estimatedOneRepMax(100, 12)).toBeNull()
    expect(estimatedOneRepMax(0, 5)).toBeNull()
  })

  it('counts volume and sets from completed sets only', () => {
    const s = session('a', '2026-12-01T11:00:00+05:30', [
      { weightKg: 40, reps: 10, completed: true },
      { weightKg: 50, reps: 8, completed: true },
      { weightKg: 60, reps: 5, completed: false },
    ])
    expect(sessionVolume(s)).toBe(800)
    expect(completedSetCount(s)).toBe(2)
  })

  it('finds personal records across finished sessions and ignores unfinished ones', () => {
    const records = personalRecords([
      session('a', '2026-12-01T11:00:00+05:30', [{ weightKg: 50, reps: 8, completed: true }]),
      session('b', '2026-12-05T11:00:00+05:30', [{ weightKg: 55, reps: 5, completed: true }]),
      session('c', null, [{ weightKg: 90, reps: 5, completed: true }]),
    ]).get('squat')!
    expect(records.heaviest?.weightKg).toBe(55)
    // 55×(1+5/30)=64.2 beats 50×(1+8/30)=63.3; the unfinished 90 kg set is ignored.
    expect(records.bestOneRepMax?.sessionId).toBe('b')
    expect(records.bestOneRepMax?.value).toBeCloseTo(64.17, 1)
  })

  it('derives the exercise category from the main muscle', () => {
    expect(exerciseCategory({ primaryMuscle: 'mobility' })).toBe('mobility')
    expect(exerciseCategory({ primaryMuscle: 'cardio' })).toBe('cardio')
    expect(exerciseCategory({ primaryMuscle: 'biceps' })).toBe('strength')
  })
})
