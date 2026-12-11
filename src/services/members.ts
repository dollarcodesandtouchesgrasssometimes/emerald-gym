import { applyDiscount } from '@/domain/payments'
import { createErrors, isBlank, isEmail, isIsoDate, isPhone, normalizePhone } from '@/domain/validation'
import { nowIso, today } from '@/lib/clock'
import { formatDate, minorUnitFactor } from '@/lib/format'
import { toCsv } from '@/lib/csv'
import type { Id, IsoDate } from '@/types/common'
import type { FitnessGoal, Gender, Member } from '@/types/gym'
import { db, mutate, newId } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { createLookups, summarizeMember, type MemberSummary } from './shared'

export type { MemberSummary } from './shared'

/**
 * Member data access. Screens call these functions and never touch the data directly,
 * so swapping the bodies for Supabase queries later does not change any screen.
 */

export const genderLabels: Record<Gender, string> = { female: 'Female', male: 'Male', other: 'Other', undisclosed: 'Prefer not to say' }
export const goalLabels: Record<FitnessGoal, string> = {
  lose_weight: 'Lose weight',
  build_muscle: 'Build muscle',
  improve_endurance: 'Improve endurance',
  general_fitness: 'General fitness',
}

/** All members (archived included; screens filter). Sorted by name. */
export function listMembers(): Promise<MemberSummary[]> {
  const data = db()
  const lookups = createLookups(data)
  const rows = data.members.map((member) => summarizeMember(member, data, lookups))
  return respond(rows.sort((a, b) => a.fullName.localeCompare(b.fullName)))
}

/** Kept for the member portal: one member with their current membership. */
export function getMember(memberId: Id): Promise<MemberSummary | null> {
  const data = db()
  const member = data.members.find((item) => item.id === memberId)
  return respond(member ? summarizeMember(member, data) : null)
}

// --- Create / edit -----------------------------------------------------------

export interface MemberInput {
  firstName: string
  lastName: string
  email: string
  phone: string
  gender: Gender
  dateOfBirth: IsoDate | ''
  goal: FitnessGoal
  trainerId: Id | null
  emergencyContactName: string
  emergencyContactPhone: string
  notes: string
}

export const emptyMemberInput: MemberInput = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  gender: 'undisclosed',
  dateOfBirth: '',
  goal: 'general_fitness',
  trainerId: null,
  emergencyContactName: '',
  emergencyContactPhone: '',
  notes: '',
}

export function memberToInput(member: Member): MemberInput {
  return {
    firstName: member.firstName,
    lastName: member.lastName,
    email: member.email,
    phone: member.phone,
    gender: member.gender,
    dateOfBirth: member.dateOfBirth,
    goal: member.goal,
    trainerId: member.trainerId,
    emergencyContactName: member.emergencyContact.name,
    emergencyContactPhone: member.emergencyContact.phone,
    notes: member.notes,
  }
}

/** Field-level validation shared by the form, CSV import and the service itself. */
export function validateMemberInput(input: MemberInput, existing: Member[], editingId?: Id): Record<string, string> {
  const check = createErrors()
  if (isBlank(input.firstName)) check.add('firstName', 'Enter a first name.')
  if (isBlank(input.lastName)) check.add('lastName', 'Enter a last name.')
  if (isBlank(input.phone)) check.add('phone', 'Enter a phone number.')
  else if (!isPhone(input.phone)) check.add('phone', 'Enter a valid phone number, e.g. +91 98765 43210.')
  if (!isBlank(input.email) && !isEmail(input.email)) check.add('email', 'Enter a valid email address.')
  if (input.dateOfBirth) {
    if (!isIsoDate(input.dateOfBirth)) check.add('dateOfBirth', 'Enter a valid date.')
    else if (input.dateOfBirth > today()) check.add('dateOfBirth', 'Date of birth cannot be in the future.')
  }
  if (!isBlank(input.emergencyContactPhone) && !isPhone(input.emergencyContactPhone)) {
    check.add('emergencyContactPhone', 'Enter a valid phone number.')
  }
  const others = existing.filter((member) => member.id !== editingId && !member.archivedAt)
  if (input.phone && others.some((member) => normalizePhone(member.phone) === normalizePhone(input.phone))) {
    check.add('phone', 'Another active member already uses this phone number.')
  }
  if (input.email && others.some((member) => member.email.toLowerCase() === input.email.trim().toLowerCase())) {
    check.add('email', 'Another active member already uses this email.')
  }
  return check.errors
}

function nextMemberCode(members: Member[]): string {
  const highest = members.reduce((max, member) => Math.max(max, Number(member.memberCode.replace(/\D/g, '')) || 0), 1000)
  return `EG-${highest + 1}`
}

function toMember(input: MemberInput, base: Pick<Member, 'id' | 'memberCode' | 'joinedOn' | 'archivedAt'>): Member {
  return {
    ...base,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    gender: input.gender,
    dateOfBirth: input.dateOfBirth || '',
    goal: input.goal,
    trainerId: input.trainerId,
    emergencyContact: { name: input.emergencyContactName.trim(), phone: input.emergencyContactPhone.trim() },
    notes: input.notes.trim(),
  }
}

export function createMember(input: MemberInput): Promise<Member> {
  return perform(() => {
    const errors = validateMemberInput(input, db().members)
    if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
    return mutate((draft) => {
      const member = toMember(input, { id: newId('m'), memberCode: nextMemberCode(draft.members), joinedOn: today(), archivedAt: null })
      draft.members.push(member)
      return member
    })
  })
}

export function updateMember(memberId: Id, input: MemberInput): Promise<Member> {
  return perform(() => {
    const current = db().members.find((member) => member.id === memberId)
    if (!current) throw new ServiceError('This member no longer exists.')
    const errors = validateMemberInput(input, db().members, memberId)
    if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
    return mutate((draft) => {
      const index = draft.members.findIndex((member) => member.id === memberId)
      draft.members[index] = toMember(input, current)
      return draft.members[index]
    })
  })
}

/** Archive hides a member from daily lists and blocks check-in. History is kept. */
export function archiveMember(memberId: Id): Promise<void> {
  return archiveMembers([memberId]).then(() => undefined)
}

/** Bulk archive in one save: all or nothing. Already archived members are skipped. */
export function archiveMembers(memberIds: Id[]): Promise<number> {
  return perform(() => {
    let archived = 0
    mutate((draft) => {
      for (const memberId of memberIds) {
        const member = draft.members.find((item) => item.id === memberId)
        if (!member) throw new ServiceError('A selected member no longer exists. Reload and try again.')
        if (member.archivedAt) continue
        member.archivedAt = nowIso()
        archived++
      }
    })
    return archived
  })
}

/**
 * Real backend: lets the member create a sign-in. They sign up with the email on their
 * record; after confirming it, the database links the account to this member.
 */
export function inviteMemberToApp(memberId: Id): Promise<void> {
  return perform(() => {
    const member = db().members.find((item) => item.id === memberId)
    if (!member) throw new ServiceError('This member no longer exists.')
    if (member.archivedAt) throw new ServiceError('Restore this member before inviting them.')
    if (!isEmail(member.email)) throw new ServiceError('Add an email address to this member first. They sign up with it.')
    mutate((draft) => {
      draft.members.find((item) => item.id === memberId)!.appInvitedAt = nowIso()
    })
  })
}

/** Whether the member has a sign-in account linked (real backend only). */
export function hasAppAccount(memberId: Id): boolean {
  return db().linkedMemberIds.includes(memberId)
}

export function restoreMember(memberId: Id): Promise<void> {
  return perform(() => {
    const member = db().members.find((item) => item.id === memberId)
    if (!member) throw new ServiceError('This member no longer exists.')
    const errors = validateMemberInput(memberToInput(member), db().members, memberId)
    if (errors.phone || errors.email) throw new ServiceError('An active member already uses this phone number or email. Edit one of them first.')
    mutate((draft) => {
      const target = draft.members.find((item) => item.id === memberId)
      if (target) target.archivedAt = null
    })
  })
}

// --- Assign trainer -------------------------------------------------------------

export function setMemberTrainer(memberId: Id, trainerId: Id | null): Promise<void> {
  return perform(() =>
    mutate((draft) => {
      const member = draft.members.find((item) => item.id === memberId)
      if (!member) throw new ServiceError('This member no longer exists.')
      if (trainerId && !draft.trainers.some((trainer) => trainer.id === trainerId)) throw new ServiceError('Unknown trainer.')
      member.trainerId = trainerId
    }),
  )
}

// --- CSV import / export ---------------------------------------------------------

/** Columns accepted in an import file, with friendly aliases for common spreadsheet headings. */
export const importColumns = [
  { key: 'firstName', label: 'first_name', aliases: ['first name', 'firstname', 'given name'], required: true },
  { key: 'lastName', label: 'last_name', aliases: ['last name', 'lastname', 'surname'], required: true },
  { key: 'phone', label: 'phone', aliases: ['mobile', 'phone number', 'contact'], required: true },
  { key: 'email', label: 'email', aliases: ['email address', 'e-mail'], required: false },
  { key: 'gender', label: 'gender', aliases: ['sex'], required: false },
  { key: 'dateOfBirth', label: 'date_of_birth', aliases: ['dob', 'birth date', 'date of birth'], required: false },
  { key: 'goal', label: 'goal', aliases: ['fitness goal'], required: false },
  { key: 'planName', label: 'plan', aliases: ['plan name', 'membership', 'membership plan'], required: false },
  { key: 'startDate', label: 'start_date', aliases: ['start date', 'membership start'], required: false },
] as const

export interface ImportRowResult {
  rowNumber: number
  values: Record<string, string>
  errors: string[]
  /** What will be created if this row is imported. */
  input: MemberInput
  planId: Id | null
  startDate: IsoDate | null
}

const normalizeHeader = (value: string) => value.trim().toLowerCase().replace(/[_-]+/g, ' ')

function parseGender(value: string): Gender | null {
  const text = value.trim().toLowerCase()
  if (!text) return 'undisclosed'
  if (['f', 'female', 'woman'].includes(text)) return 'female'
  if (['m', 'male', 'man'].includes(text)) return 'male'
  if (['other', 'o', 'non-binary'].includes(text)) return 'other'
  return null
}

function parseGoal(value: string): FitnessGoal | null {
  const text = value.trim().toLowerCase()
  if (!text) return 'general_fitness'
  const match = Object.entries(goalLabels).find(([key, label]) => key === text.replace(/ /g, '_') || label.toLowerCase() === text)
  return match ? (match[0] as FitnessGoal) : null
}

/**
 * Checks parsed CSV rows without saving anything: maps headers, validates every field,
 * finds duplicates against existing members and within the file.
 */
export function previewMemberImport(rows: string[][]): Promise<{ missingColumns: string[]; results: ImportRowResult[] }> {
  const data = db()
  const [headerRow = [], ...body] = rows
  const headers = headerRow.map(normalizeHeader)
  const columnIndex = Object.fromEntries(
    importColumns.map((column) => [
      column.key,
      headers.findIndex((header) => header === normalizeHeader(column.label) || (column.aliases as readonly string[]).includes(header)),
    ]),
  ) as Record<(typeof importColumns)[number]['key'], number>
  const missingColumns = importColumns.filter((column) => column.required && columnIndex[column.key] === -1).map((column) => column.label)

  const seenPhones = new Set<string>()
  const results: ImportRowResult[] = missingColumns.length
    ? []
    : body.slice(0, 500).map((cells, index) => {
        const get = (key: keyof typeof columnIndex) => (columnIndex[key] >= 0 ? (cells[columnIndex[key]] ?? '').trim() : '')
        const values = Object.fromEntries(importColumns.map((column) => [column.key, get(column.key)]))
        const errors: string[] = []
        const gender = parseGender(get('gender'))
        const goal = parseGoal(get('goal'))
        if (!gender) errors.push(`Unknown gender "${get('gender')}"`)
        if (!goal) errors.push(`Unknown goal "${get('goal')}"`)
        const input: MemberInput = { ...emptyMemberInput, firstName: get('firstName'), lastName: get('lastName'), phone: get('phone'), email: get('email'), dateOfBirth: get('dateOfBirth'), gender: gender ?? 'undisclosed', goal: goal ?? 'general_fitness' }
        errors.push(...Object.values(validateMemberInput(input, data.members)))

        const phoneKey = normalizePhone(input.phone)
        if (phoneKey && seenPhones.has(phoneKey)) errors.push('Same phone number appears earlier in this file')
        seenPhones.add(phoneKey)

        let planId: Id | null = null
        const planName = get('planName')
        if (planName) {
          const plan = data.membershipPlans.find((item) => item.name.toLowerCase() === planName.toLowerCase())
          if (!plan) errors.push(`No plan called "${planName}"`)
          else if (!plan.isActive) errors.push(`Plan "${plan.name}" is inactive`)
          else planId = plan.id
        }
        const startDate = get('startDate') || null
        if (startDate && !isIsoDate(startDate)) errors.push('Start date must be YYYY-MM-DD')
        if (startDate && !planName) errors.push('Start date given without a plan')
        return { rowNumber: index + 2, values, errors, input, planId, startDate: planId ? (startDate ?? today()) : null }
      })
  return respond({ missingColumns, results })
}

/**
 * Imports the valid rows of a preview. Members with a plan get an unpaid membership,
 * which then shows as an outstanding balance in Payments.
 */
export function importMembers(rows: ImportRowResult[]): Promise<{ imported: number; withPlan: number }> {
  return perform(() => {
    const valid = rows.filter((row) => row.errors.length === 0)
    if (!valid.length) throw new ServiceError('There are no valid rows to import.')
    return mutate((draft) => {
      let withPlan = 0
      for (const row of valid) {
        if (Object.keys(validateMemberInput(row.input, draft.members)).length) continue
        const member = toMember(row.input, { id: newId('m'), memberCode: nextMemberCode(draft.members), joinedOn: today(), archivedAt: null })
        draft.members.push(member)
        const plan = row.planId ? draft.membershipPlans.find((item) => item.id === row.planId) : null
        if (plan && row.startDate) {
          const end = new Date(`${row.startDate}T00:00:00Z`)
          end.setUTCMonth(end.getUTCMonth() + plan.durationMonths)
          end.setUTCDate(end.getUTCDate() - 1)
          draft.memberships.push({
            id: newId('ms'),
            memberId: member.id,
            planId: plan.id,
            startDate: row.startDate,
            endDate: end.toISOString().slice(0, 10),
            price: applyDiscount(plan.price, plan.discountPercent),
            kind: 'new',
            createdAt: nowIso(),
          })
          withPlan++
        }
      }
      return { imported: valid.length, withPlan }
    })
  })
}

export function importTemplateCsv(): string {
  return toCsv(
    importColumns.map((column) => column.label),
    [
      ['Asha', 'Verma', '+91 98111 22334', 'asha.verma@example.com', 'female', '1995-06-12', 'Lose weight', 'Monthly', today()],
      ['Rakesh', 'Bose', '+91 98111 22335', '', 'male', '', 'Build muscle', 'Quarterly', ''],
    ],
  )
}

/** CSV of the given members (or all), with their membership and balance. */
export function exportMembersCsv(memberIds?: Id[]): Promise<string> {
  const data = db()
  const lookups = createLookups(data)
  const chosen = memberIds ? data.members.filter((member) => memberIds.includes(member.id)) : data.members
  const rows = chosen.map((member) => summarizeMember(member, data, lookups))
  return respond(
    toCsv(
      ['member_code', 'first_name', 'last_name', 'phone', 'email', 'gender', 'date_of_birth', 'joined_on', 'goal', 'plan', 'status', 'valid_until', 'balance_due', 'trainer', 'archived'],
      rows.map((row) => [
        row.memberCode,
        row.firstName,
        row.lastName,
        row.phone,
        row.email,
        row.gender,
        row.dateOfBirth,
        row.joinedOn,
        goalLabels[row.goal],
        row.plan?.name ?? '',
        row.status ?? 'none',
        row.membership ? formatDate(row.membership.endDate) : '',
        row.balanceDue ? String(row.balanceDue.amountMinor / minorUnitFactor(row.balanceDue.currency)) : '0',
        row.trainerName ?? '',
        row.archivedAt ? 'yes' : 'no',
      ]),
    ),
  )
}
