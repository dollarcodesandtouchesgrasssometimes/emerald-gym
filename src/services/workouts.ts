import { computeAchievements, type Achievements } from '@/domain/achievements'
import { completedSetCount, personalRecords, sessionVolume, type PersonalRecord } from '@/domain/workouts'
import { isBlank } from '@/domain/validation'
import { localDateOf, nowIso, today } from '@/lib/clock'
import { addDays, dayOfWeek, weekDates } from '@/lib/dates'
import { getSettings } from '@/store/settings'
import type { Id, IsoDate } from '@/types/common'
import type { Exercise, RoutineExercise, SessionExercise, SessionSet, WorkoutRoutine, WorkoutSession, WorkoutTemplate } from '@/types/fitness'
import { db, mutate, newId, type MockDatabase } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { memberFullName, requireMember } from './shared'

/**
 * Member workouts: routines, weekly schedule, logged sessions and personal records.
 * Every function takes the member's id and only touches that member's records.
 */

const FAST = 60

function trainerName(data: MockDatabase, trainerId: Id | null): string | null {
  const trainer = trainerId ? data.trainers.find((item) => item.id === trainerId) : undefined
  return trainer ? memberFullName(trainer) : null
}

function ownRoutine(data: MockDatabase, memberId: Id, routineId: Id): WorkoutRoutine {
  const routine = data.workoutRoutines.find((item) => item.id === routineId && item.memberId === memberId)
  if (!routine) throw new ServiceError('This routine no longer exists.')
  return routine
}

function ownSession(data: MockDatabase, memberId: Id, sessionId: Id): WorkoutSession {
  const session = data.workoutSessions.find((item) => item.id === sessionId && item.memberId === memberId)
  if (!session) throw new ServiceError('This workout no longer exists.')
  return session
}

function finishedSessions(data: MockDatabase, memberId: Id): WorkoutSession[] {
  return data.workoutSessions.filter((session) => session.memberId === memberId && session.completedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

export function sessionMinutes(session: Pick<WorkoutSession, 'startedAt' | 'completedAt' | 'pausedMs'>): number | null {
  return session.completedAt ? Math.max(1, Math.round((Date.parse(session.completedAt) - Date.parse(session.startedAt) - (session.pausedMs ?? 0)) / 60_000)) : null
}

/** Active (unpaused) time of a session in ms, at `at`. */
export function sessionElapsedMs(session: Pick<WorkoutSession, 'startedAt' | 'completedAt' | 'pausedMs' | 'pausedAt'>, at: number): number {
  const end = session.completedAt ? Date.parse(session.completedAt) : session.pausedAt ? Date.parse(session.pausedAt) : at
  return Math.max(0, end - Date.parse(session.startedAt) - (session.pausedMs ?? 0))
}

export interface SessionSummary {
  id: Id
  name: string
  routineId: Id | null
  date: IsoDate
  startedAt: string
  completedAt: string | null
  minutes: number | null
  exerciseCount: number
  setCount: number
  volumeKg: number
}

function summarize(session: WorkoutSession): SessionSummary {
  return {
    id: session.id,
    name: session.name,
    routineId: session.routineId,
    date: localDateOf(session.startedAt),
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    minutes: sessionMinutes(session),
    exerciseCount: session.exercises.length,
    setCount: completedSetCount(session),
    volumeKg: Math.round(sessionVolume(session)),
  }
}

// --- Overview -------------------------------------------------------------------------

export interface RoutineView extends WorkoutRoutine {
  trainerName: string | null
  lastDoneOn: IsoDate | null
}

export interface ProgramView extends WorkoutTemplate {
  isAssigned: boolean
  assignedBy: string | null
  /** Already copied into the member's routines. */
  isAdded: boolean
}

export interface WorkoutOverview {
  routines: RoutineView[]
  programs: ProgramView[]
  week: { date: IsoDate; routines: { id: Id; name: string }[]; sessions: SessionSummary[]; isToday: boolean; isPast: boolean }[]
  today: { routines: RoutineView[]; doneToday: SessionSummary[] }
  active: SessionSummary | null
  recent: SessionSummary[]
  stats: { thisWeek: number; last30Days: number; totalSessions: number }
  /** Names of the exercises used in the member's routines. */
  exerciseNames: Record<Id, string>
}

export async function getWorkoutOverview(memberId: Id): Promise<WorkoutOverview> {
  const data = db()
  requireMember(data, memberId)
  const onDate = today()
  const sessions = finishedSessions(data, memberId)
  const assignment = data.templateAssignments.find((item) => item.memberId === memberId && item.kind === 'workout')
  const routines: RoutineView[] = data.workoutRoutines
    .filter((routine) => routine.memberId === memberId)
    .map((routine) => ({
      ...routine,
      trainerName: trainerName(data, routine.trainerId),
      lastDoneOn: sessions.find((session) => session.routineId === routine.id)?.startedAt.slice(0, 10) ?? null,
    }))
    .sort((a, b) => (Math.min(...a.scheduledDays, 7) - Math.min(...b.scheduledDays, 7)) || a.name.localeCompare(b.name))
  const dates = weekDates(onDate, getSettings().regional.weekStartsOn)
  const active = data.workoutSessions.find((session) => session.memberId === memberId && !session.completedAt)
  return respond({
    routines,
    programs: data.workoutTemplates
      .map((template) => ({
        ...template,
        isAssigned: assignment?.templateId === template.id,
        assignedBy: assignment?.templateId === template.id ? trainerName(data, assignment.trainerId) : null,
        isAdded: routines.some((routine) => routine.programId === template.id),
      }))
      .sort((a, b) => Number(b.isAssigned) - Number(a.isAssigned)),
    week: dates.map((date) => ({
      date,
      routines: routines.filter((routine) => routine.scheduledDays.includes(dayOfWeek(date))).map((routine) => ({ id: routine.id, name: routine.name })),
      sessions: sessions.filter((session) => localDateOf(session.startedAt) === date).map(summarize),
      isToday: date === onDate,
      isPast: date < onDate,
    })),
    today: {
      routines: routines.filter((routine) => routine.scheduledDays.includes(dayOfWeek(onDate))),
      doneToday: sessions.filter((session) => localDateOf(session.startedAt) === onDate).map(summarize),
    },
    active: active ? summarize(active) : null,
    recent: sessions.slice(0, 5).map(summarize),
    stats: {
      thisWeek: sessions.filter((session) => dates.includes(localDateOf(session.startedAt))).length,
      last30Days: sessions.filter((session) => localDateOf(session.startedAt) > addDays(onDate, -30)).length,
      totalSessions: sessions.length,
    },
    exerciseNames: Object.fromEntries(data.exercises.filter((exercise) => routines.some((routine) => routine.exercises.some((item) => item.exerciseId === exercise.id))).map((exercise) => [exercise.id, exercise.name])),
  })
}

// --- Routines -------------------------------------------------------------------------

export async function getRoutine(memberId: Id, routineId: Id): Promise<RoutineView | null> {
  const data = db()
  requireMember(data, memberId)
  const routine = data.workoutRoutines.find((item) => item.id === routineId && item.memberId === memberId)
  return respond(routine ? { ...routine, trainerName: trainerName(data, routine.trainerId), lastDoneOn: null } : null)
}

export interface RoutineInput {
  name: string
  description: string
  scheduledDays: number[]
  exercises: RoutineExercise[]
}

export function validateRoutine(input: RoutineInput, exercises: Exercise[]): Record<string, string> {
  const errors: Record<string, string> = {}
  if (isBlank(input.name)) errors.name = 'Name the routine.'
  if (!input.exercises.length) errors.exercises = 'Add at least one exercise.'
  input.exercises.forEach((item, index) => {
    const exercise = exercises.find((candidate) => candidate.id === item.exerciseId)
    if (!exercise) errors[`exercises.${index}`] = 'This exercise is no longer in the library.'
    else if (!(item.sets >= 1 && item.sets <= 10)) errors[`exercises.${index}`] = 'Use 1 to 10 sets.'
    else if (exercise.tracking === 'duration' ? !(item.durationMinutes && item.durationMinutes > 0 && item.durationMinutes <= 180) : !(item.reps && item.reps >= 1 && item.reps <= 100)) {
      errors[`exercises.${index}`] = exercise.tracking === 'duration' ? 'Enter 1 to 180 minutes.' : 'Enter 1 to 100 reps.'
    } else if (item.weightKg !== null && !(item.weightKg >= 0 && item.weightKg <= 500)) errors[`exercises.${index}`] = 'Enter a weight up to 500 kg.'
    else if (!(item.restSeconds >= 0 && item.restSeconds <= 600)) errors[`exercises.${index}`] = 'Rest must be 0 to 600 seconds.'
  })
  return errors
}

/**
 * Creates or edits a routine. Trainer routines can be rescheduled by the member, but their
 * exercises stay as the trainer set them (members can copy it to make their own version).
 */
export function saveRoutine(memberId: Id, input: RoutineInput, routineId?: Id): Promise<WorkoutRoutine> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    const existing = routineId ? ownRoutine(data, memberId, routineId) : null
    if (existing?.source === 'trainer') {
      return mutate((draft) => {
        const routine = ownRoutine(draft, memberId, existing.id)
        routine.scheduledDays = [...new Set(input.scheduledDays)].sort()
        return routine
      })
    }
    const errors = validateRoutine(input, data.exercises)
    if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
    return mutate((draft) => {
      const values = {
        name: input.name.trim(),
        description: input.description.trim(),
        scheduledDays: [...new Set(input.scheduledDays)].sort(),
        exercises: input.exercises.map((item) => ({ ...item })),
      }
      if (existing) {
        const routine = ownRoutine(draft, memberId, existing.id)
        Object.assign(routine, values)
        return routine
      }
      const routine: WorkoutRoutine = { id: newId('rt'), memberId, source: 'member', trainerId: null, programId: null, createdAt: nowIso(), ...values }
      draft.workoutRoutines.push(routine)
      return routine
    })
  })
}

export function duplicateRoutine(memberId: Id, routineId: Id): Promise<WorkoutRoutine> {
  return perform(() => {
    requireMember(db(), memberId)
    return mutate((draft) => {
      const source = ownRoutine(draft, memberId, routineId)
      const copy: WorkoutRoutine = { ...structuredClone(source), id: newId('rt'), name: `${source.name} (my copy)`, source: 'member', trainerId: null, scheduledDays: [], createdAt: nowIso() }
      draft.workoutRoutines.push(copy)
      return copy
    })
  })
}

export function deleteRoutine(memberId: Id, routineId: Id): Promise<void> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    const routine = ownRoutine(data, memberId, routineId)
    if (routine.source === 'trainer') throw new ServiceError('Routines from your trainer can be unscheduled but not deleted. Ask your trainer to remove it.')
    mutate((draft) => {
      draft.workoutRoutines = draft.workoutRoutines.filter((item) => item.id !== routineId)
    })
  })
}

/**
 * Adds every day of a gym program as a routine. Days are spread over the week
 * (e.g. 3 days -> Mon, Wed, Fri) and can be rescheduled afterwards.
 */
export function addProgramToRoutines(memberId: Id, templateId: Id): Promise<number> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    const template = data.workoutTemplates.find((item) => item.id === templateId)
    if (!template) throw new ServiceError('This program no longer exists.')
    if (data.workoutRoutines.some((routine) => routine.memberId === memberId && routine.programId === templateId)) throw new ServiceError('This program is already in your routines.')
    const assignment = data.templateAssignments.find((item) => item.memberId === memberId && item.kind === 'workout' && item.templateId === templateId)
    const spread: Record<number, number[]> = { 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] }
    const days = spread[template.days.length] ?? []
    return mutate((draft) => {
      template.days.forEach((day, index) => {
        draft.workoutRoutines.push({
          id: newId('rt'),
          memberId,
          name: template.days.length > 1 ? `${day.name} · ${template.name.replace(/\s*\(.*\)$/, '')}` : template.name,
          description: template.description,
          source: assignment ? 'trainer' : 'program',
          trainerId: assignment?.trainerId ?? null,
          programId: template.id,
          scheduledDays: days[index] !== undefined ? [days[index]] : [],
          exercises: day.exercises.map((item) => ({ ...item, weightKg: null })),
          createdAt: nowIso(),
        })
      })
      return template.days.length
    })
  })
}

// --- Sessions ---------------------------------------------------------------------------

/** The most recent finished session's sets for an exercise, before a given time. */
function previousSets(data: MockDatabase, memberId: Id, exerciseId: Id, before: string): { date: IsoDate; sets: SessionSet[] } | null {
  for (const session of finishedSessions(data, memberId)) {
    if (session.startedAt >= before) continue
    const exercise = session.exercises.find((item) => item.exerciseId === exerciseId && item.sets.some((set) => set.completed))
    if (exercise) return { date: localDateOf(session.startedAt), sets: exercise.sets.filter((set) => set.completed) }
  }
  return null
}

function plannedSets(data: MockDatabase, memberId: Id, item: RoutineExercise, startedAt: string): SessionExercise {
  const previous = previousSets(data, memberId, item.exerciseId, startedAt)
  return {
    exerciseId: item.exerciseId,
    restSeconds: item.restSeconds,
    sets: Array.from({ length: item.sets }, (_, index) => {
      const last = previous?.sets[Math.min(index, previous.sets.length - 1)]
      return {
        id: newId('set'),
        reps: item.reps,
        // Start from what you lifted last time; otherwise the routine's target.
        weightKg: last?.weightKg ?? item.weightKg,
        durationMinutes: item.durationMinutes,
        completed: false,
      }
    }),
  }
}

export function startSession(memberId: Id, source: { routineId: Id } | { empty: true }): Promise<WorkoutSession> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    const active = data.workoutSessions.find((session) => session.memberId === memberId && !session.completedAt)
    if (active) throw new ServiceError(`Finish or discard “${active.name}” before starting another workout.`)
    const startedAt = nowIso()
    const routine = 'routineId' in source ? ownRoutine(data, memberId, source.routineId) : null
    const session: WorkoutSession = {
      id: newId('ws'),
      memberId,
      routineId: routine?.id ?? null,
      name: routine?.name ?? 'Quick workout',
      startedAt,
      completedAt: null,
      exercises: routine ? routine.exercises.map((item) => plannedSets(data, memberId, item, startedAt)) : [],
      notes: '',
    }
    return mutate((draft) => {
      draft.workoutSessions.push(session)
      return session
    })
  })
}

export interface SessionDetail {
  session: WorkoutSession
  minutes: number | null
  exercises: (SessionExercise & { exercise: Exercise; previous: { date: IsoDate; sets: SessionSet[] } | null; record: PersonalRecord | null })[]
}

export async function getSession(memberId: Id, sessionId: Id): Promise<SessionDetail | null> {
  const data = db()
  requireMember(data, memberId)
  const session = data.workoutSessions.find((item) => item.id === sessionId && item.memberId === memberId)
  if (!session) return respond(null)
  // Records from other sessions, so a new best in this session can be highlighted.
  const records = personalRecords(finishedSessions(data, memberId).filter((item) => item.id !== session.id))
  return respond(
    {
      session,
      minutes: sessionMinutes(session),
      exercises: session.exercises.flatMap((item) => {
        const exercise = data.exercises.find((candidate) => candidate.id === item.exerciseId)
        return exercise ? [{ ...item, exercise, previous: previousSets(data, memberId, item.exerciseId, session.startedAt), record: records.get(item.exerciseId) ?? null }] : []
      }),
    },
    FAST,
  )
}

function editableSession(draft: MockDatabase, memberId: Id, sessionId: Id): WorkoutSession {
  const session = ownSession(draft, memberId, sessionId)
  if (session.completedAt) throw new ServiceError('This workout is finished. Start a new one to log more.')
  return session
}

export function updateSessionSet(memberId: Id, sessionId: Id, exerciseIndex: number, setId: Id, patch: Partial<Omit<SessionSet, 'id'>>): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    if (patch.weightKg !== undefined && patch.weightKg !== null && !(patch.weightKg >= 0 && patch.weightKg <= 500)) throw new ServiceError('Enter a weight up to 500 kg.')
    if (patch.reps !== undefined && patch.reps !== null && !(patch.reps >= 0 && patch.reps <= 200)) throw new ServiceError('Enter up to 200 reps.')
    if (patch.durationMinutes !== undefined && patch.durationMinutes !== null && !(patch.durationMinutes >= 0 && patch.durationMinutes <= 300)) throw new ServiceError('Enter up to 300 minutes.')
    mutate((draft) => {
      const set = editableSession(draft, memberId, sessionId).exercises[exerciseIndex]?.sets.find((item) => item.id === setId)
      if (!set) throw new ServiceError('This set no longer exists.')
      Object.assign(set, patch)
    })
  }, FAST)
}

export function addSessionSet(memberId: Id, sessionId: Id, exerciseIndex: number): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      const exercise = editableSession(draft, memberId, sessionId).exercises[exerciseIndex]
      if (!exercise) throw new ServiceError('This exercise is no longer in the workout.')
      const last = exercise.sets[exercise.sets.length - 1]
      exercise.sets.push({ id: newId('set'), reps: last?.reps ?? 10, weightKg: last?.weightKg ?? null, durationMinutes: last?.durationMinutes ?? null, completed: false })
    })
  }, FAST)
}

export function removeSessionSet(memberId: Id, sessionId: Id, exerciseIndex: number, setId: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      const exercise = editableSession(draft, memberId, sessionId).exercises[exerciseIndex]
      if (!exercise) throw new ServiceError('This exercise is no longer in the workout.')
      exercise.sets = exercise.sets.filter((item) => item.id !== setId)
    })
  }, FAST)
}

export function addSessionExercise(memberId: Id, sessionId: Id, exerciseId: Id): Promise<void> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    const exercise = data.exercises.find((item) => item.id === exerciseId)
    if (!exercise) throw new ServiceError('This exercise is no longer in the library.')
    mutate((draft) => {
      const session = editableSession(draft, memberId, sessionId)
      const duration = exercise.tracking === 'duration'
      session.exercises.push(plannedSets(data, memberId, { exerciseId, sets: duration ? 1 : 3, reps: duration ? null : 10, durationMinutes: duration ? 10 : null, restSeconds: 60, weightKg: null }, session.startedAt))
    })
  }, FAST)
}

export function removeSessionExercise(memberId: Id, sessionId: Id, exerciseIndex: number): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      const session = editableSession(draft, memberId, sessionId)
      session.exercises.splice(exerciseIndex, 1)
    })
  }, FAST)
}

export function moveSessionExercise(memberId: Id, sessionId: Id, exerciseIndex: number, direction: -1 | 1): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      const list = editableSession(draft, memberId, sessionId).exercises
      const target = exerciseIndex + direction
      if (target < 0 || target >= list.length) return
      ;[list[exerciseIndex], list[target]] = [list[target], list[exerciseIndex]]
    })
  }, FAST)
}

export function finishSession(memberId: Id, sessionId: Id, notes: string): Promise<SessionSummary & { newRecords: string[] }> {
  return perform(() => {
    const data = db()
    requireMember(data, memberId)
    const session = ownSession(data, memberId, sessionId)
    if (session.completedAt) throw new ServiceError('This workout is already finished.')
    if (completedSetCount(session) === 0) throw new ServiceError('Tick at least one completed set, or discard the workout.')
    const before = personalRecords(finishedSessions(data, memberId))
    return mutate((draft) => {
      const target = ownSession(draft, memberId, sessionId)
      target.completedAt = nowIso()
      if (target.pausedAt) target.pausedMs = (target.pausedMs ?? 0) + Date.parse(target.completedAt) - Date.parse(target.pausedAt)
      target.pausedAt = null
      target.notes = notes.trim()
      // Unticked sets were not done: drop them so history and records stay honest.
      target.exercises = target.exercises.map((item) => ({ ...item, sets: item.sets.filter((set) => set.completed) })).filter((item) => item.sets.length > 0)
      const after = personalRecords([target])
      const newRecords = [...after.values()].flatMap((record) => {
        const old = before.get(record.exerciseId)
        const name = draft.exercises.find((item) => item.id === record.exerciseId)?.name ?? ''
        if (record.bestOneRepMax && (!old?.bestOneRepMax || record.bestOneRepMax.value > old.bestOneRepMax.value + 0.01)) return [name]
        if (record.mostReps && (!old?.mostReps || record.mostReps.reps > old.mostReps.reps)) return [name]
        if (record.longest && (!old?.longest || record.longest.minutes > old.longest.minutes)) return [name]
        return []
      })
      return { ...summarize(target), newRecords }
    })
  })
}

/** Pauses or resumes the workout clock. */
export function setSessionPaused(memberId: Id, sessionId: Id, paused: boolean): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      const session = editableSession(draft, memberId, sessionId)
      if (paused && !session.pausedAt) session.pausedAt = nowIso()
      if (!paused && session.pausedAt) {
        session.pausedMs = (session.pausedMs ?? 0) + Date.parse(nowIso()) - Date.parse(session.pausedAt)
        session.pausedAt = null
      }
    })
  }, 0)
}

/** Saves notes during a workout so they survive leaving the screen. */
export function updateSessionNotes(memberId: Id, sessionId: Id, notes: string): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      editableSession(draft, memberId, sessionId).notes = notes.slice(0, 1000)
    })
  }, 0)
}

export function discardSession(memberId: Id, sessionId: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      editableSession(draft, memberId, sessionId)
      draft.workoutSessions = draft.workoutSessions.filter((item) => item.id !== sessionId)
    })
  })
}

export function deleteSession(memberId: Id, sessionId: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      ownSession(draft, memberId, sessionId)
      draft.workoutSessions = draft.workoutSessions.filter((item) => item.id !== sessionId)
    })
  })
}

// --- History and records -------------------------------------------------------------

export async function listSessionHistory(memberId: Id): Promise<SessionSummary[]> {
  const data = db()
  requireMember(data, memberId)
  return respond(finishedSessions(data, memberId).map(summarize))
}

export interface RecordRow extends PersonalRecord {
  exercise: Exercise
}

export async function getPersonalRecords(memberId: Id): Promise<RecordRow[]> {
  const data = db()
  requireMember(data, memberId)
  const records = personalRecords(finishedSessions(data, memberId))
  return respond(
    [...records.values()]
      .flatMap((record) => {
        const exercise = data.exercises.find((item) => item.id === record.exerciseId)
        return exercise ? [{ ...record, exercise }] : []
      })
      .sort((a, b) => a.exercise.name.localeCompare(b.exercise.name)),
  )
}

export interface ExerciseDetail {
  exercise: Exercise
  record: PersonalRecord | null
  /** Best set from each of the last sessions with this exercise, oldest first. */
  history: { date: IsoDate; bestWeightKg: number | null; bestReps: number | null; minutes: number | null }[]
}

export async function getExerciseDetail(memberId: Id, exerciseId: Id): Promise<ExerciseDetail | null> {
  const data = db()
  requireMember(data, memberId)
  const exercise = data.exercises.find((item) => item.id === exerciseId)
  if (!exercise) return respond(null)
  const sessions = finishedSessions(data, memberId)
  const history = sessions
    .flatMap((session) => {
      const sets = session.exercises.filter((item) => item.exerciseId === exerciseId).flatMap((item) => item.sets.filter((set) => set.completed))
      if (!sets.length) return []
      const best = [...sets].sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0) || (b.reps ?? 0) - (a.reps ?? 0))[0]
      return [{ date: localDateOf(session.startedAt), bestWeightKg: best.weightKg, bestReps: best.reps, minutes: Math.max(...sets.map((set) => set.durationMinutes ?? 0)) || null }]
    })
    .slice(0, 12)
    .reverse()
  return respond({ exercise, record: personalRecords(sessions).get(exerciseId) ?? null, history })
}

// --- Fitness overview (progress screen) ----------------------------------------------

export interface FitnessOverview {
  /** Last 4 weeks, oldest first: workouts finished in each 7-day block. */
  weeklyWorkouts: { from: IsoDate; count: number }[]
  workouts28Days: number
  minutes28Days: number
  volumeKg28Days: number
  gymVisits28Days: number
  /** Weeks (of the last 4) with at least one workout. */
  activeWeeks: number
  /** Days of the last 7 (including today) with at least one food logged. */
  nutritionDaysLogged: number
  personalRecordCount: number
}

/** Plain counts from the member's own logs. It draws no health conclusions. */
export async function getFitnessOverview(memberId: Id): Promise<FitnessOverview> {
  const data = db()
  requireMember(data, memberId)
  const onDate = today()
  const since = addDays(onDate, -27)
  const sessions = finishedSessions(data, memberId)
  const recent = sessions.filter((session) => localDateOf(session.startedAt) >= since)
  const weeklyWorkouts = [0, 1, 2, 3].map((index) => {
    const from = addDays(since, index * 7)
    const to = addDays(from, 6)
    return { from, count: recent.filter((session) => localDateOf(session.startedAt) >= from && localDateOf(session.startedAt) <= to).length }
  })
  const lastWeek = addDays(onDate, -6)
  return respond({
    weeklyWorkouts,
    workouts28Days: recent.length,
    minutes28Days: recent.reduce((sum, session) => sum + (sessionMinutes(session) ?? 0), 0),
    volumeKg28Days: Math.round(recent.reduce((sum, session) => sum + sessionVolume(session), 0)),
    gymVisits28Days: data.attendance.filter((record) => record.memberId === memberId && localDateOf(record.checkInAt) >= since && localDateOf(record.checkInAt) <= onDate).length,
    activeWeeks: weeklyWorkouts.filter((week) => week.count > 0).length,
    nutritionDaysLogged: new Set(data.nutritionLog.filter((entry) => entry.memberId === memberId && entry.date >= lastWeek && entry.date <= onDate).map((entry) => entry.date)).size,
    personalRecordCount: personalRecords(sessions).size,
  })
}

// --- Achievements -------------------------------------------------------------------------

/** Streaks, monthly goals and badges from the member's own visits, workouts and records. */
export async function getAchievements(memberId: Id): Promise<Achievements> {
  const data = db()
  requireMember(data, memberId)
  const sessions = finishedSessions(data, memberId)
  return respond(
    computeAchievements({
      today: today(),
      visitDates: data.attendance.filter((record) => record.memberId === memberId).map((record) => localDateOf(record.checkInAt)),
      workoutDates: sessions.map((session) => localDateOf(session.startedAt)),
      recordCount: personalRecords(sessions).size,
    }),
  )
}
