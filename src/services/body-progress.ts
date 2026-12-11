import { createErrors, isIsoDate } from '@/domain/validation'
import { today } from '@/lib/clock'
import { addDays } from '@/lib/dates'
import type { Id, IsoDate } from '@/types/common'
import type { BodyMeasurement, FitnessProfile, ProgressPhoto } from '@/types/fitness'
import { db, mutate, newId, type MockDatabase } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { requireMember } from './shared'

/** Member body progress: weight, measurements, goals and private progress photos. */

export const MEASUREMENT_FIELDS = ['weightKg', 'bodyFatPercent', 'waistCm', 'chestCm', 'hipsCm', 'armCm', 'thighCm', 'shouldersCm'] as const
export type MeasurementField = (typeof MEASUREMENT_FIELDS)[number]

export interface FieldProgress {
  start: { value: number; date: IsoDate } | null
  current: { value: number; date: IsoDate } | null
  /** Change over roughly the last 30 days (current minus the value ~30 days earlier). */
  change30Days: number | null
  points: { date: IsoDate; value: number }[]
}

export interface BodyProgress {
  entries: BodyMeasurement[]
  fields: Record<MeasurementField, FieldProgress>
  goals: Pick<FitnessProfile, 'goalWeightKg' | 'goalBodyFatPercent' | 'goalWaistCm'>
  photos: ProgressPhoto[]
}

function profileOf(data: MockDatabase, memberId: Id): FitnessProfile {
  return data.fitnessProfiles.find((profile) => profile.memberId === memberId) ?? { memberId, heightCm: null, activityLevel: 'moderate', diet: 'any', goalWeightKg: null, goalBodyFatPercent: null, goalWaistCm: null }
}

export async function getBodyProgress(memberId: Id): Promise<BodyProgress> {
  const data = db()
  requireMember(data, memberId)
  const entries = data.bodyMeasurements.filter((entry) => entry.memberId === memberId).sort((a, b) => a.measuredOn.localeCompare(b.measuredOn))
  const monthAgo = addDays(today(), -30)
  const fields = Object.fromEntries(
    MEASUREMENT_FIELDS.map((field) => {
      const points = entries.flatMap((entry) => (entry[field] == null ? [] : [{ date: entry.measuredOn, value: entry[field] as number }]))
      const current = points[points.length - 1] ?? null
      const earlier = [...points].reverse().find((point) => point.date <= monthAgo)
      return [field, {
        start: points[0] ? { value: points[0].value, date: points[0].date } : null,
        current: current ? { value: current.value, date: current.date } : null,
        change30Days: current && earlier ? current.value - earlier.value : null,
        points,
      }]
    }),
  ) as Record<MeasurementField, FieldProgress>
  const profile = profileOf(data, memberId)
  return respond({
    entries: [...entries].reverse(),
    fields,
    goals: { goalWeightKg: profile.goalWeightKg, goalBodyFatPercent: profile.goalBodyFatPercent, goalWaistCm: profile.goalWaistCm },
    photos: data.progressPhotos.filter((photo) => photo.memberId === memberId).sort((a, b) => b.takenOn.localeCompare(a.takenOn)),
  })
}

export type BodyEntryInput = Omit<BodyMeasurement, 'id' | 'memberId'>

const limits: Record<MeasurementField, [number, number, string]> = {
  weightKg: [25, 300, 'kg'],
  bodyFatPercent: [3, 60, '%'],
  waistCm: [40, 200, 'cm'],
  chestCm: [50, 200, 'cm'],
  hipsCm: [50, 200, 'cm'],
  armCm: [15, 80, 'cm'],
  thighCm: [25, 120, 'cm'],
  shouldersCm: [70, 180, 'cm'],
}

/**
 * Saves a weigh-in and/or measurements for a date. A second entry on the same date fills
 * in or replaces that date's values instead of creating a duplicate.
 */
export function saveBodyEntry(memberId: Id, input: BodyEntryInput, replaceId?: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    const check = createErrors()
    if (!isIsoDate(input.measuredOn) || input.measuredOn > today()) check.add('measuredOn', 'Choose today or an earlier date.')
    for (const field of MEASUREMENT_FIELDS) {
      const value = input[field]
      const [min, max, unit] = limits[field]
      if (value !== null && !(value >= min && value <= max)) check.add(field, `Enter ${min} to ${max} ${unit}.`)
    }
    if (MEASUREMENT_FIELDS.every((field) => input[field] === null)) check.add('weightKg', 'Enter at least one value.')
    if (replaceId && db().bodyMeasurements.some((entry) => entry.memberId === memberId && entry.id !== replaceId && entry.measuredOn === input.measuredOn)) check.add('measuredOn', 'There is already an entry on this date. Edit that one instead.')
    if (!check.ok) throw new ServiceError('Please fix the highlighted fields.', check.errors)
    mutate((draft) => {
      if (replaceId) {
        // Editing replaces every value, so a cleared field is removed.
        const entry = draft.bodyMeasurements.find((item) => item.id === replaceId && item.memberId === memberId)
        if (!entry) throw new ServiceError('This entry no longer exists.')
        Object.assign(entry, input)
        return
      }
      const existing = draft.bodyMeasurements.find((entry) => entry.memberId === memberId && entry.measuredOn === input.measuredOn)
      if (existing) {
        for (const field of MEASUREMENT_FIELDS) if (input[field] !== null) existing[field] = input[field]
      } else {
        draft.bodyMeasurements.push({ id: newId('bm'), memberId, ...input })
      }
    })
  })
}

export function deleteBodyEntry(memberId: Id, entryId: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      if (!draft.bodyMeasurements.some((entry) => entry.id === entryId && entry.memberId === memberId)) throw new ServiceError('This entry no longer exists.')
      draft.bodyMeasurements = draft.bodyMeasurements.filter((entry) => entry.id !== entryId)
    })
  })
}

// --- Photos (memory only) ----------------------------------------------------------

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024

/** Keeps a progress photo in memory for this session. It is never uploaded or stored. */
export function addProgressPhoto(memberId: Id, input: { takenOn: IsoDate; pose: ProgressPhoto['pose']; dataUrl: string; note: string }): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    if (!input.dataUrl.startsWith('data:image/')) throw new ServiceError('Choose an image.')
    if (!isIsoDate(input.takenOn) || input.takenOn > today()) throw new ServiceError('Choose today or an earlier date.')
    mutate((draft) => {
      draft.progressPhotos.push({ id: newId('ph'), memberId, takenOn: input.takenOn, pose: input.pose, dataUrl: input.dataUrl, note: input.note.trim().slice(0, 140) })
    })
  }, 60)
}

export function deleteProgressPhoto(memberId: Id, photoId: Id): Promise<void> {
  return perform(() => {
    requireMember(db(), memberId)
    mutate((draft) => {
      draft.progressPhotos = draft.progressPhotos.filter((photo) => !(photo.id === photoId && photo.memberId === memberId))
    })
  }, 60)
}
