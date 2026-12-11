import { usesSupabase } from '@/config/data-source'
import { createErrors, isBlank } from '@/domain/validation'
import { nowIso } from '@/lib/clock'
import type { Id } from '@/types/common'
import type {
  Difficulty,
  Exercise,
  NutritionTemplate,
  NutritionTemplateMeal,
  TemplateAssignment,
  WorkoutTemplate,
  WorkoutTemplateDay,
} from '@/types/fitness'
import { db, mutate, newId, resetMemberFitnessData } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { memberFullName } from './shared'

export function listExercises(): Promise<Exercise[]> {
  return respond([...db().exercises].sort((a, b) => a.name.localeCompare(b.name)))
}

/**
 * Restores the member's demo fitness records (food diary, workouts, measurements…) to the
 * sample data and removes in-memory photos and assistant chats. Demo only.
 */
export function resetMyFitnessData(memberId: Id): Promise<void> {
  if (usesSupabase) return Promise.reject(new ServiceError('Resetting to sample data is only available in the demo.'))
  return perform(() => {
    if (!db().members.some((member) => member.id === memberId)) throw new ServiceError('Member not found.')
    resetMemberFitnessData(memberId)
  })
}

// --- Templates (owner / trainer side) ---------------------------------------------------

export interface AssignmentRow extends TemplateAssignment {
  memberName: string
  memberCode: string
  trainerName: string | null
}

export interface TemplateLibrary {
  workout: (WorkoutTemplate & { assignments: AssignmentRow[] })[]
  nutrition: (NutritionTemplate & { assignments: AssignmentRow[] })[]
}

export function getTemplateLibrary(): Promise<TemplateLibrary> {
  const data = db()
  const rows: AssignmentRow[] = data.templateAssignments.flatMap((assignment) => {
    const member = data.members.find((item) => item.id === assignment.memberId)
    if (!member || member.archivedAt) return []
    const trainer = data.trainers.find((item) => item.id === assignment.trainerId)
    return [{ ...assignment, memberName: memberFullName(member), memberCode: member.memberCode, trainerName: trainer ? memberFullName(trainer) : null }]
  })
  const forTemplate = (kind: TemplateAssignment['kind'], id: Id) =>
    rows.filter((row) => row.kind === kind && row.templateId === id).sort((a, b) => a.memberName.localeCompare(b.memberName))
  return respond({
    workout: data.workoutTemplates.map((template) => ({ ...template, assignments: forTemplate('workout', template.id) })),
    nutrition: data.nutritionTemplates.map((template) => ({ ...template, assignments: forTemplate('nutrition', template.id) })),
  })
}

export interface WorkoutTemplateInput {
  name: string
  description: string
  level: Difficulty
  days: WorkoutTemplateDay[]
}

export function validateWorkoutTemplate(input: WorkoutTemplateInput): Record<string, string> {
  const check = createErrors()
  if (isBlank(input.name)) check.add('name', 'Enter a template name.')
  if (!input.days.length) check.add('days', 'Add at least one day.')
  input.days.forEach((day, index) => {
    if (isBlank(day.name)) check.add(`days.${index}.name`, 'Name this day.')
    if (!day.exercises.length) check.add(`days.${index}.exercises`, 'Add at least one exercise.')
    if (day.exercises.some((exercise) => exercise.sets < 1 || exercise.sets > 20)) check.add(`days.${index}.exercises`, 'Sets must be 1 to 20.')
    if (day.exercises.some((exercise) => exercise.reps === null && exercise.durationMinutes === null)) {
      check.add(`days.${index}.exercises`, 'Each exercise needs reps or a duration.')
    }
  })
  return check.errors
}

export function saveWorkoutTemplate(input: WorkoutTemplateInput, templateId?: Id): Promise<WorkoutTemplate> {
  return perform(() => {
    const errors = validateWorkoutTemplate(input)
    if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
    return mutate((draft) => {
      const values = { name: input.name.trim(), description: input.description.trim(), level: input.level, days: input.days.map((day) => ({ ...day, name: day.name.trim() })) }
      if (templateId) {
        const template = draft.workoutTemplates.find((item) => item.id === templateId)
        if (!template) throw new ServiceError('This template no longer exists.')
        Object.assign(template, values)
        return template
      }
      const template: WorkoutTemplate = { id: newId('wt'), ...values, createdAt: nowIso() }
      draft.workoutTemplates.push(template)
      return template
    })
  })
}

export interface NutritionTemplateInput {
  name: string
  description: string
  calories: number
  proteinGrams: number
  carbsGrams: number
  fatGrams: number
  meals: NutritionTemplateMeal[]
}

export function validateNutritionTemplate(input: NutritionTemplateInput): Record<string, string> {
  const check = createErrors()
  if (isBlank(input.name)) check.add('name', 'Enter a template name.')
  if (!(input.calories >= 800 && input.calories <= 6000)) check.add('calories', 'Calories must be between 800 and 6,000.')
  for (const field of ['proteinGrams', 'carbsGrams', 'fatGrams'] as const) {
    if (!(input[field] >= 0 && input[field] <= 600)) check.add(field, 'Enter 0 to 600 g.')
  }
  const macroCalories = input.proteinGrams * 4 + input.carbsGrams * 4 + input.fatGrams * 9
  if (check.ok && Math.abs(macroCalories - input.calories) > input.calories * 0.15) {
    check.add('calories', `Macros add up to about ${Math.round(macroCalories)} kcal. Keep within 15% of the calorie target.`)
  }
  if (input.meals.some((meal) => isBlank(meal.description))) check.add('meals', 'Describe every meal or remove it.')
  return check.errors
}

export function saveNutritionTemplate(input: NutritionTemplateInput, templateId?: Id): Promise<NutritionTemplate> {
  return perform(() => {
    const errors = validateNutritionTemplate(input)
    if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
    return mutate((draft) => {
      const values = { ...input, name: input.name.trim(), description: input.description.trim() }
      if (templateId) {
        const template = draft.nutritionTemplates.find((item) => item.id === templateId)
        if (!template) throw new ServiceError('This template no longer exists.')
        Object.assign(template, values)
        return template
      }
      const template: NutritionTemplate = { id: newId('nt'), ...values, createdAt: nowIso() }
      draft.nutritionTemplates.push(template)
      return template
    })
  })
}

/**
 * Assigns a template to members. A member has one workout and one nutrition template at
 * a time, so an existing assignment of the same kind is replaced.
 */
export function assignTemplate(kind: TemplateAssignment['kind'], templateId: Id, memberIds: Id[], trainerId: Id | null): Promise<{ assigned: number; replaced: number }> {
  return perform(() => {
    if (!memberIds.length) throw new ServiceError('Choose at least one member.')
    return mutate((draft) => {
      const exists = kind === 'workout' ? draft.workoutTemplates.some((item) => item.id === templateId) : draft.nutritionTemplates.some((item) => item.id === templateId)
      if (!exists) throw new ServiceError('This template no longer exists.')
      const chosen = new Set(memberIds)
      const before = draft.templateAssignments.length
      draft.templateAssignments = draft.templateAssignments.filter((assignment) => !(assignment.kind === kind && chosen.has(assignment.memberId)))
      const replaced = before - draft.templateAssignments.length
      for (const memberId of memberIds) {
        draft.templateAssignments.push({ id: newId('ta'), memberId, kind, templateId, trainerId, assignedAt: nowIso() })
      }
      return { assigned: memberIds.length, replaced }
    })
  })
}

export function removeAssignment(assignmentId: Id): Promise<void> {
  return perform(() =>
    mutate((draft) => {
      draft.templateAssignments = draft.templateAssignments.filter((assignment) => assignment.id !== assignmentId)
    }),
  )
}

/** Deletes a template and its assignments. */
export function deleteTemplate(kind: TemplateAssignment['kind'], templateId: Id): Promise<void> {
  return perform(() =>
    mutate((draft) => {
      if (kind === 'workout') draft.workoutTemplates = draft.workoutTemplates.filter((item) => item.id !== templateId)
      else draft.nutritionTemplates = draft.nutritionTemplates.filter((item) => item.id !== templateId)
      draft.templateAssignments = draft.templateAssignments.filter((assignment) => !(assignment.kind === kind && assignment.templateId === templateId))
    }),
  )
}
