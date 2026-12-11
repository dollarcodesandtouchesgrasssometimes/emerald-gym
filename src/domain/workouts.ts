import type { Exercise, SessionSet, WorkoutSession } from '@/types/fitness'

/** Pure workout maths: volume, estimated one-rep max and personal records. */

/**
 * Estimated one-rep max with the Epley formula: weight × (1 + reps / 30). Reliable only
 * for sets of roughly 1–10 reps, so higher-rep sets are ignored.
 */
export function estimatedOneRepMax(weightKg: number, reps: number): number | null {
  if (weightKg <= 0 || reps < 1 || reps > 10) return null
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30)
}

export function setVolume(set: Pick<SessionSet, 'weightKg' | 'reps'>): number {
  return (set.weightKg ?? 0) * (set.reps ?? 0)
}

export function sessionVolume(session: WorkoutSession): number {
  return session.exercises.reduce((sum, exercise) => sum + exercise.sets.filter((item) => item.completed).reduce((total, item) => total + setVolume(item), 0), 0)
}

export function completedSetCount(session: WorkoutSession): number {
  return session.exercises.reduce((sum, exercise) => sum + exercise.sets.filter((item) => item.completed).length, 0)
}

export interface PersonalRecord {
  exerciseId: string
  heaviest: { weightKg: number; reps: number; sessionId: string; date: string } | null
  bestOneRepMax: { value: number; weightKg: number; reps: number; sessionId: string; date: string } | null
  mostReps: { reps: number; sessionId: string; date: string } | null
  longest: { minutes: number; sessionId: string; date: string } | null
}

/** Records per exercise, from completed sets of finished sessions. */
export function personalRecords(sessions: WorkoutSession[]): Map<string, PersonalRecord> {
  const records = new Map<string, PersonalRecord>()
  for (const session of sessions) {
    if (!session.completedAt) continue
    const date = session.completedAt.slice(0, 10)
    for (const exercise of session.exercises) {
      const record = records.get(exercise.exerciseId) ?? { exerciseId: exercise.exerciseId, heaviest: null, bestOneRepMax: null, mostReps: null, longest: null }
      for (const set of exercise.sets) {
        if (!set.completed) continue
        if (set.weightKg && set.reps) {
          if (!record.heaviest || set.weightKg > record.heaviest.weightKg || (set.weightKg === record.heaviest.weightKg && set.reps > record.heaviest.reps)) {
            record.heaviest = { weightKg: set.weightKg, reps: set.reps, sessionId: session.id, date }
          }
          const oneRepMax = estimatedOneRepMax(set.weightKg, set.reps)
          if (oneRepMax && (!record.bestOneRepMax || oneRepMax > record.bestOneRepMax.value)) {
            record.bestOneRepMax = { value: oneRepMax, weightKg: set.weightKg, reps: set.reps, sessionId: session.id, date }
          }
        }
        if (set.reps && !set.weightKg && (!record.mostReps || set.reps > record.mostReps.reps)) record.mostReps = { reps: set.reps, sessionId: session.id, date }
        if (set.durationMinutes && (!record.longest || set.durationMinutes > record.longest.minutes)) record.longest = { minutes: set.durationMinutes, sessionId: session.id, date }
      }
      records.set(exercise.exerciseId, record)
    }
  }
  return records
}

export const muscleLabels = {
  chest: 'Chest',
  back: 'Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  legs: 'Legs',
  glutes: 'Glutes',
  core: 'Core',
  full_body: 'Full body',
  cardio: 'Cardio',
  mobility: 'Mobility',
} as const

export const equipmentLabels = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  machine: 'Machine',
  cable: 'Cable',
  kettlebell: 'Kettlebell',
  bodyweight: 'Bodyweight',
  band: 'Band',
  cardio_machine: 'Cardio machine',
} as const

export const difficultyLabels = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const

export type ExerciseCategory = 'strength' | 'cardio' | 'mobility'
export const categoryLabels: Record<ExerciseCategory, string> = { strength: 'Strength', cardio: 'Cardio', mobility: 'Mobility' }

/** Category follows from the main muscle group, so it never disagrees with it. */
export function exerciseCategory(exercise: Pick<Exercise, 'primaryMuscle'>): ExerciseCategory {
  return exercise.primaryMuscle === 'cardio' || exercise.primaryMuscle === 'mobility' ? exercise.primaryMuscle : 'strength'
}
