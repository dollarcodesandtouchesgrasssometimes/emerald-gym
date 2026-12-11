import { createErrors, isBlank, isEmail, isPhone, isTime } from '@/domain/validation'
import { today } from '@/lib/clock'
import type { Id } from '@/types/common'
import type { Trainer, TrainerShift } from '@/types/gym'
import { db, mutate, newId } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { isActiveOn, memberFullName } from './shared'

/** Trainers: profiles, weekly schedules and assigned members. */

export interface TrainerWithMembers extends Trainer {
  fullName: string
  members: { id: Id; name: string; memberCode: string; isActive: boolean }[]
  weeklyHours: number
}

const shiftHours = (shift: TrainerShift) => {
  const [startHour, startMinute] = shift.start.split(':').map(Number)
  const [endHour, endMinute] = shift.end.split(':').map(Number)
  return (endHour * 60 + endMinute - startHour * 60 - startMinute) / 60
}

export function listTrainers(): Promise<TrainerWithMembers[]> {
  const data = db()
  const onDate = today()
  return respond(
    data.trainers.map((trainer) => ({
      ...trainer,
      fullName: memberFullName(trainer),
      weeklyHours: trainer.schedule.reduce((sum, shift) => sum + shiftHours(shift), 0),
      members: data.members
        .filter((member) => member.trainerId === trainer.id && !member.archivedAt)
        .map((member) => ({
          id: member.id,
          name: memberFullName(member),
          memberCode: member.memberCode,
          isActive: isActiveOn(data.memberships.filter((term) => term.memberId === member.id), onDate),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    })),
  )
}

export interface TrainerInput {
  firstName: string
  lastName: string
  email: string
  phone: string
  specialties: string[]
  bio: string
  salaryMajor: number
  currency: string
  schedule: TrainerShift[]
}

export function validateTrainerInput(input: TrainerInput): Record<string, string> {
  const check = createErrors()
  if (isBlank(input.firstName)) check.add('firstName', 'Enter a first name.')
  if (isBlank(input.lastName)) check.add('lastName', 'Enter a last name.')
  if (!isPhone(input.phone)) check.add('phone', 'Enter a valid phone number.')
  if (!isBlank(input.email) && !isEmail(input.email)) check.add('email', 'Enter a valid email address.')
  if (!Number.isFinite(input.salaryMajor) || input.salaryMajor < 0) check.add('salary', 'Enter a salary of zero or more.')
  input.schedule.forEach((shift, index) => {
    if (!isTime(shift.start) || !isTime(shift.end)) check.add(`schedule.${index}`, 'Use HH:MM times.')
    else if (shift.end <= shift.start) check.add(`schedule.${index}`, 'End time must be after start time.')
  })
  return check.errors
}

export function saveTrainer(input: TrainerInput, toMinor: (major: number) => number, trainerId?: Id): Promise<Trainer> {
  return perform(() => {
    const errors = validateTrainerInput(input)
    if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
    return mutate((draft) => {
      const values = {
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone.trim(),
        specialties: input.specialties.map((item) => item.trim()).filter(Boolean),
        bio: input.bio.trim(),
        monthlySalary: { amountMinor: toMinor(input.salaryMajor), currency: input.currency },
        schedule: [...input.schedule].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.start.localeCompare(b.start)),
      }
      if (trainerId) {
        const trainer = draft.trainers.find((item) => item.id === trainerId)
        if (!trainer) throw new ServiceError('This trainer no longer exists.')
        Object.assign(trainer, values)
        return trainer
      }
      const trainer: Trainer = { id: newId('t'), joinedOn: today(), ...values }
      draft.trainers.push(trainer)
      return trainer
    })
  })
}

/** Replaces the trainer's member list: listed members are assigned, others released. */
export function setTrainerMembers(trainerId: Id, memberIds: Id[]): Promise<void> {
  return perform(() =>
    mutate((draft) => {
      if (!draft.trainers.some((trainer) => trainer.id === trainerId)) throw new ServiceError('This trainer no longer exists.')
      const chosen = new Set(memberIds)
      for (const member of draft.members) {
        if (chosen.has(member.id)) member.trainerId = trainerId
        else if (member.trainerId === trainerId) member.trainerId = null
      }
    }),
  )
}
