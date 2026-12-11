import { getMembershipStatus } from '@/domain/membership'
import { localDateOf, localHourOf, nowIso, today } from '@/lib/clock'
import { addDays, dayOfWeek } from '@/lib/dates'
import { getSettings } from '@/store/settings'
import type { Id, IsoDate } from '@/types/common'
import type { AttendanceRecord, CheckInMethod, Member } from '@/types/gym'
import { db, mutate, newId } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { isActiveOn, memberFullName } from './shared'

/**
 * Attendance: check-ins, check-outs and statistics.
 *
 * QR check-in here is a SIMULATION. The code on a member card is just the member code,
 * which anyone could copy. A production system needs signed, short-lived codes checked
 * by a server.
 */

export interface AttendanceRow extends AttendanceRecord {
  memberName: string
  memberCode: string
  /** Minutes inside, null while still checked in. */
  durationMinutes: number | null
}

export interface ListAttendanceOptions {
  memberId?: Id
  /** Inclusive local dates. */
  from?: IsoDate
  to?: IsoDate
}

/** Newest first. */
export function listAttendance({ memberId, from, to }: ListAttendanceOptions = {}): Promise<AttendanceRow[]> {
  const data = db()
  const members = new Map(data.members.map((member) => [member.id, member]))
  const rows = data.attendance
    .filter((record) => !memberId || record.memberId === memberId)
    .filter((record) => !from || localDateOf(record.checkInAt) >= from)
    .filter((record) => !to || localDateOf(record.checkInAt) <= to)
    .map((record) => {
      const member = members.get(record.memberId)
      return {
        ...record,
        memberName: member ? memberFullName(member) : 'Unknown member',
        memberCode: member?.memberCode ?? '',
        durationMinutes: record.checkOutAt ? Math.round((Date.parse(record.checkOutAt) - Date.parse(record.checkInAt)) / 60000) : null,
      }
    })
    .sort((a, b) => b.checkInAt.localeCompare(a.checkInAt))
  return respond(rows)
}

// --- Check-in ---------------------------------------------------------------------

export interface CheckInEligibility {
  member: Member
  name: string
  canCheckIn: boolean
  /** Why not, or a warning such as "expires in 3 days". */
  message: string
  tone: 'success' | 'warning' | 'danger'
  isInside: boolean
}

function eligibility(member: Member): CheckInEligibility {
  const data = db()
  const onDate = today()
  const name = memberFullName(member)
  const terms = data.memberships.filter((membership) => membership.memberId === member.id)
  const isInside = data.attendance.some((record) => record.memberId === member.id && record.checkOutAt === null && localDateOf(record.checkInAt) === onDate)
  const covering = terms.find((term) => term.startDate <= onDate && onDate <= term.endDate)
  if (member.archivedAt) return { member, name, canCheckIn: false, message: 'Member is archived.', tone: 'danger', isInside }
  if (isInside) return { member, name, canCheckIn: false, message: 'Already checked in.', tone: 'warning', isInside }
  if (!covering) {
    const upcoming = terms.find((term) => term.startDate > onDate)
    return { member, name, canCheckIn: false, message: upcoming ? `Membership starts on ${upcoming.startDate}.` : 'No active membership.', tone: 'danger', isInside }
  }
  const status = getMembershipStatus(covering, onDate)
  return { member, name, canCheckIn: true, message: status === 'expiring' ? `Membership ends ${covering.endDate}. Remind them to renew.` : 'Membership active.', tone: status === 'expiring' ? 'warning' : 'success', isInside }
}

/** Members matching a name, code or phone, with whether they can check in now. */
export function searchCheckInCandidates(query: string): Promise<CheckInEligibility[]> {
  const text = query.trim().toLowerCase()
  if (text.length < 2) return respond([])
  const digits = text.replace(/\D/g, '')
  const matches = db()
    .members.filter(
      (member) =>
        memberFullName(member).toLowerCase().includes(text) ||
        member.memberCode.toLowerCase().includes(text) ||
        (digits.length >= 4 && member.phone.replace(/\D/g, '').includes(digits)),
    )
    .slice(0, 8)
  return respond(matches.map(eligibility), 80)
}

export function checkIn(memberId: Id, method: CheckInMethod): Promise<AttendanceRecord> {
  return perform(() => {
    const member = db().members.find((item) => item.id === memberId)
    if (!member) throw new ServiceError('This member no longer exists.')
    const status = eligibility(member)
    const requireActive = method === 'manual' || getSettings().checkIn.requireActiveMembership
    if (status.isInside) throw new ServiceError(`${status.name} is already checked in.`)
    if (member.archivedAt) throw new ServiceError(`${status.name} is archived. Restore them first.`)
    if (!status.canCheckIn && requireActive) throw new ServiceError(`${status.name}: ${status.message}`)
    return mutate((draft) => {
      const record: AttendanceRecord = { id: newId('att'), memberId, checkInAt: nowIso(), checkOutAt: null, method }
      draft.attendance.push(record)
      return record
    })
  })
}

export function checkOut(recordId: Id): Promise<AttendanceRecord> {
  return perform(() =>
    mutate((draft) => {
      const record = draft.attendance.find((item) => item.id === recordId)
      if (!record) throw new ServiceError('This check-in no longer exists.')
      if (record.checkOutAt) throw new ServiceError('Already checked out.')
      record.checkOutAt = nowIso()
      return record
    }),
  )
}

/** Prefix of the demo QR payload printed on member cards: 'EMERALD-DEMO:EG-1001'. */
export const DEMO_QR_PREFIX = 'EMERALD-DEMO:'

export interface QrValidation {
  ok: boolean
  message: string
  eligibility: CheckInEligibility | null
}

/**
 * SIMULATED QR validation: checks the payload format and looks up the member code.
 * It does not verify a signature or expiry — that needs a server.
 */
export function validateDemoQr(payload: string): Promise<QrValidation> {
  return perform(() => {
    if (!getSettings().checkIn.qrEnabled) return { ok: false, message: 'QR check-in is turned off in Settings.', eligibility: null }
    const text = payload.trim()
    if (!text.toUpperCase().startsWith(DEMO_QR_PREFIX)) return { ok: false, message: 'Not an Emerald Gym member code.', eligibility: null }
    const code = text.slice(DEMO_QR_PREFIX.length).trim().toUpperCase()
    const member = db().members.find((item) => item.memberCode.toUpperCase() === code)
    if (!member) return { ok: false, message: `No member with code ${code}.`, eligibility: null }
    const result = eligibility(member)
    const blocks = !result.canCheckIn && (result.isInside || member.archivedAt || getSettings().checkIn.requireActiveMembership)
    return { ok: !blocks, message: result.message, eligibility: result }
  }, 500)
}

// --- Statistics -------------------------------------------------------------------

export interface AttendanceStats {
  totalVisits: number
  uniqueMembers: number
  averagePerDay: number
  averageMinutes: number
  insideNow: number
  /** One entry per day in range. */
  daily: { date: IsoDate; visits: number }[]
  /** Index 0 = Sunday. Average visits on that weekday. */
  byWeekday: number[]
  /** Visits by local check-in hour, 0-23. */
  byHour: number[]
  /** Share of check-ins made by QR, 0-1. */
  qrShare: number
  /** Active members with no visit in the last 14 days. */
  inactive: { id: Id; name: string; lastVisit: IsoDate | null }[]
}

export function getAttendanceStats(from: IsoDate, to: IsoDate): Promise<AttendanceStats> {
  const data = db()
  const onDate = today()
  const records = data.attendance.filter((record) => {
    const date = localDateOf(record.checkInAt)
    return date >= from && date <= to
  })
  const days: IsoDate[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) days.push(date)
  const counts = new Map<IsoDate, number>()
  const byHour = Array.from({ length: 24 }, () => 0)
  let minutes = 0
  let finished = 0
  for (const record of records) {
    const date = localDateOf(record.checkInAt)
    counts.set(date, (counts.get(date) ?? 0) + 1)
    byHour[localHourOf(record.checkInAt)]++
    if (record.checkOutAt) {
      minutes += (Date.parse(record.checkOutAt) - Date.parse(record.checkInAt)) / 60000
      finished++
    }
  }
  const weekdayTotals = Array.from({ length: 7 }, () => ({ visits: 0, days: 0 }))
  for (const date of days) {
    weekdayTotals[dayOfWeek(date)].visits += counts.get(date) ?? 0
    weekdayTotals[dayOfWeek(date)].days++
  }

  const recentCutoff = addDays(onDate, -13)
  const lastVisit = new Map<Id, IsoDate>()
  for (const record of data.attendance) {
    const date = localDateOf(record.checkInAt)
    if (date > (lastVisit.get(record.memberId) ?? '')) lastVisit.set(record.memberId, date)
  }
  const inactive = data.members
    .filter((member) => !member.archivedAt && isActiveOn(data.memberships.filter((term) => term.memberId === member.id), onDate))
    .filter((member) => (lastVisit.get(member.id) ?? '') < recentCutoff)
    .map((member) => ({ id: member.id, name: memberFullName(member), lastVisit: lastVisit.get(member.id) ?? null }))
    .sort((a, b) => (a.lastVisit ?? '').localeCompare(b.lastVisit ?? ''))

  return respond({
    totalVisits: records.length,
    uniqueMembers: new Set(records.map((record) => record.memberId)).size,
    averagePerDay: days.length ? records.length / days.length : 0,
    averageMinutes: finished ? minutes / finished : 0,
    insideNow: data.attendance.filter((record) => record.checkOutAt === null && localDateOf(record.checkInAt) === onDate).length,
    daily: days.map((date) => ({ date, visits: counts.get(date) ?? 0 })),
    byWeekday: weekdayTotals.map((day) => (day.days ? day.visits / day.days : 0)),
    byHour,
    qrShare: records.length ? records.filter((record) => record.method === 'qr').length / records.length : 0,
    inactive,
  })
}
