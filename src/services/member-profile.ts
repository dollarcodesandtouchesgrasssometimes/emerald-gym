import { today } from '@/lib/clock'
import { addDays } from '@/lib/dates'
import type { Id } from '@/types/common'
import { listAttendance, type AttendanceRow } from './attendance'
import { getTemplateLibrary } from './fitness'
import { listMembershipsForMember, type MembershipWithDetails } from './memberships'
import { db } from './mock-db'
import { respond } from './mock-latency'
import { listPayments, type PaymentRow } from './payments'
import { summarizeMember, type MemberSummary } from './shared'

/** Everything the owner's member profile screen shows, in one call. */
export interface MemberProfile {
  member: MemberSummary
  memberships: MembershipWithDetails[]
  payments: PaymentRow[]
  attendance: AttendanceRow[]
  visitsLast30Days: number
  plans: { workout: string | null; nutrition: string | null }
}

export async function getMemberProfile(memberId: Id): Promise<MemberProfile | null> {
  const data = db()
  const member = data.members.find((item) => item.id === memberId)
  if (!member) return respond(null)
  const [memberships, payments, attendance, library] = await Promise.all([
    listMembershipsForMember(memberId),
    listPayments({ memberId }),
    listAttendance({ memberId }),
    getTemplateLibrary(),
  ])
  const since = addDays(today(), -29)
  const assigned = (kind: 'workout' | 'nutrition') =>
    (kind === 'workout' ? library.workout : library.nutrition).find((template) => template.assignments.some((row) => row.memberId === memberId))?.name ?? null
  return {
    member: summarizeMember(member, db()),
    memberships,
    payments,
    attendance,
    visitsLast30Days: attendance.filter((record) => record.checkInAt.slice(0, 10) >= since).length,
    plans: { workout: assigned('workout'), nutrition: assigned('nutrition') },
  }
}
