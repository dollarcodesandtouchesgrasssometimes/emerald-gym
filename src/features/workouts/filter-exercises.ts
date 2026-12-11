import { exerciseCategory, muscleLabels, type ExerciseCategory } from '@/domain/workouts'
import type { Difficulty, Equipment, Exercise, MuscleGroup } from '@/types/fitness'

export interface ExerciseFilter {
  query: string
  muscle: MuscleGroup | 'all'
  equipment: Equipment | 'all'
  difficulty?: Difficulty | 'all'
  category?: ExerciseCategory | 'all'
}

export function filterExercises(list: Exercise[], filter: ExerciseFilter): Exercise[] {
  const needle = filter.query.trim().toLowerCase()
  return list.filter(
    (exercise) =>
      (!needle || exercise.name.toLowerCase().includes(needle) || muscleLabels[exercise.primaryMuscle].toLowerCase().includes(needle)) &&
      (filter.muscle === 'all' || exercise.primaryMuscle === filter.muscle || exercise.secondaryMuscles.includes(filter.muscle)) &&
      (filter.equipment === 'all' || exercise.equipment === filter.equipment) &&
      (!filter.difficulty || filter.difficulty === 'all' || exercise.difficulty === filter.difficulty) &&
      (!filter.category || filter.category === 'all' || exerciseCategory(exercise) === filter.category),
  )
}
