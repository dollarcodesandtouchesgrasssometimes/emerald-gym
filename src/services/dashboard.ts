import { currentMembership, EXPIRING_WITHIN_DAYS, getMembershipStatus } from '@/domain/membership'
import { membershipBalance } from '@/domain/payments'
import { localDateOf, localHourOf, now, today } from '@/lib/clock'
import { addDays, addMonths, monthKey } from '@/lib/dates'
import { getSettings } from '@/store/settings'
import type { Id, IsoDate, IsoDateTime, Money } from '@/types/common'
import type { Membership } from '@/types/gym'
import { db } from './mock-db'
import { respond } from './mock-latency'
import { isActiveOn, memberFullName } from './shared'

/** Everything the owner dashboard shows, computed from the shared data. */

export interface ExpiringMember {
  memberId: Id
  name: string
  planName: string
  endDate: IsoDate
  daysLeft: number
  hasRenewal: boolean
}

export type ActivityItem =
  | { kind: 'payment'; at: IsoDateTime; memberId: Id; name: string; amount: Money; status: 'paid' | 'under_review' | 'rejected' | 'failed' | 'pending' }
  | { kind: 'check_in'; at: IsoDateTime; memberId: Id; name: string }
  | { kind: 'membership'; at: IsoDateTime; memberId: Id; name: string; planName: string; isRenewal: boolean }

export interface OutstandingBalance {
  memberId: Id
  name: string
  planName: string
  due: Money
  isOverdue: boolean
}

export interface DashboardAlert {
  id: string
  tone: 'danger' | 'warning' | 'info'
  title: string
  detail: string
  /** Where the owner can act on it. */
  href: string
  actionLabel: string
}

export interface OwnerDashboard {
  totalMembers: number
  activeMemberships: number
  revenueThisMonth: Money
  revenueLastMonthToDate: Money
  /** New (not renewal) memberships starting this month. */
  newMembersThisMonth: number
  /** Of the members active 90 days ago, how many are still active today. */
  retention: { startActive: number; retained: number; rate: number | null }
  /** Memberships that ended in the last 90 days, and how many were renewed. */
  renewals: { ended: number; renewed: number; rate: number | null }
  /** Largest unpaid balances first. */
  outstandingList: OutstandingBalance[]
  pendingReview: { count: number; total: Money }
  outstanding: { count: number; total: Money; overdueCount: number }
  checkInsToday: number
  insideNow: number
  expiring: ExpiringMember[]
  /** Confirmed payments per month, last 12 months (revenue, not profit). */
  revenueTrend: { month: string; revenue: number }[]
  membershipGrowth: { month: string; active: number; joined: number }[]
  /** Last 14 days. */
  attendanceTrend: { date: IsoDate; visits: number }[]
  /** Average check-ins per hour of day over the last 28 days (5-22h). */
  busyHours: { hour: number; average: number }[]
  recentActivity: ActivityItem[]
  alerts: DashboardAlert[]
}

export function getOwnerDashboard(): Promise<OwnerDashboard> {
  const data = db()
  const onDate = today()
  const currency = getSettings().regional.currency
  const money = (amountMinor: number): Money => ({ amountMinor, currency })
  const month = monthKey(onDate)
  const lastMonthSameDay = addMonths(onDate, -1)
  const members = data.members.filter((member) => !member.archivedAt)
  const memberById = new Map(data.members.map((member) => [member.id, member]))
  const planName = (planId: Id) => data.membershipPlans.find((plan) => plan.id === planId)?.name ?? 'Plan'
  const termsByMember = new Map<Id, Membership[]>()
  for (const term of data.memberships) termsByMember.set(term.memberId, [...(termsByMember.get(term.memberId) ?? []), term])

  const paid = data.payments.filter((payment) => payment.status === 'paid' && payment.paidAt)
  const revenueBetween = (from: IsoDate, to: IsoDate) =>
    paid.filter((payment) => localDateOf(payment.paidAt!) >= from && localDateOf(payment.paidAt!) <= to).reduce((sum, payment) => sum + payment.amount.amountMinor, 0)

  const revenueThisMonth = revenueBetween(`${month}-01`, onDate)

  const underReview = data.payments.filter((payment) => payment.status === 'under_review')
  const balances = data.memberships
    .filter((term) => !memberById.get(term.memberId)?.archivedAt)
    .map((term) => ({ term, balance: membershipBalance(term, data.payments, onDate) }))
    .filter((row) => row.balance.due.amountMinor > 0)

  const expiring: ExpiringMember[] = members.flatMap((member) => {
    const terms = termsByMember.get(member.id) ?? []
    const membership = currentMembership(terms, onDate)
    if (!membership || getMembershipStatus(membership, onDate) !== 'expiring') return []
    const daysLeft = Math.round((Date.parse(membership.endDate) - Date.parse(onDate)) / 86_400_000) + 1
    return [{ memberId: member.id, name: memberFullName(member), planName: planName(membership.planId), endDate: membership.endDate, daysLeft, hasRenewal: terms.some((term) => term.startDate > membership.endDate) }]
  })

  const monthsBack = Array.from({ length: 6 }, (_, index) => addMonths(`${month}-01`, index - 5))
  const yearBack = Array.from({ length: 12 }, (_, index) => addMonths(`${month}-01`, index - 11))

  const windowStart = addDays(onDate, -90)
  const activeThen = members.filter((member) => isActiveOn(termsByMember.get(member.id) ?? [], windowStart))
  const retainedNow = activeThen.filter((member) => isActiveOn(termsByMember.get(member.id) ?? [], onDate))
  const endedTerms = data.memberships.filter((term) => term.endDate >= windowStart && term.endDate < onDate && !memberById.get(term.memberId)?.archivedAt)
  const renewedTerms = endedTerms.filter((term) => (termsByMember.get(term.memberId) ?? []).some((other) => other.startDate > term.endDate))
  const todayRecords = data.attendance.filter((record) => localDateOf(record.checkInAt) === onDate)
  const recentRecords = data.attendance.filter((record) => localDateOf(record.checkInAt) >= addDays(onDate, -27))
  const busyHours = Array.from({ length: 18 }, (_, index) => {
    const hour = index + 5
    const count = recentRecords.filter((record) => localHourOf(record.checkInAt) === hour).length
    return { hour, average: count / 28 }
  })

  const recentActivity: ActivityItem[] = [
    ...data.payments.map((payment) => ({ kind: 'payment' as const, at: payment.paidAt ?? payment.createdAt, memberId: payment.memberId, name: memberFullName(memberById.get(payment.memberId) ?? { firstName: 'Unknown', lastName: '' }), amount: payment.amount, status: payment.status })),
    ...todayRecords.map((record) => ({ kind: 'check_in' as const, at: record.checkInAt, memberId: record.memberId, name: memberFullName(memberById.get(record.memberId) ?? { firstName: 'Unknown', lastName: '' }) })),
    ...data.memberships.map((term) => ({ kind: 'membership' as const, at: term.createdAt, memberId: term.memberId, name: memberFullName(memberById.get(term.memberId) ?? { firstName: 'Unknown', lastName: '' }), planName: planName(term.planId), isRenewal: term.kind === 'renewal' })),
  ]
    .filter((item) => Date.parse(item.at) <= now().getTime()) // sample data can hold future-dated terms
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 8)

  const overdue = balances.filter((row) => row.balance.isOverdue)
  const lastVisit = new Map<Id, IsoDate>()
  for (const record of data.attendance) {
    const date = localDateOf(record.checkInAt)
    if (date > (lastVisit.get(record.memberId) ?? '')) lastVisit.set(record.memberId, date)
  }
  const inactive = members.filter((member) => isActiveOn(termsByMember.get(member.id) ?? [], onDate) && (lastVisit.get(member.id) ?? '') < addDays(onDate, -13))
  const unrenewed = expiring.filter((item) => !item.hasRenewal)

  const alerts: DashboardAlert[] = [
    underReview.length && { id: 'review', tone: 'warning' as const, title: `${underReview.length} payment ${underReview.length === 1 ? 'proof needs' : 'proofs need'} review`, detail: 'Check your bank or UPI app before approving. Screenshots are not proof of settlement.', href: '/owner/payments?status=under_review', actionLabel: 'Review' },
    overdue.length && { id: 'overdue', tone: 'danger' as const, title: `${overdue.length} overdue ${overdue.length === 1 ? 'balance' : 'balances'}`, detail: 'Memberships that have started but are not fully paid.', href: '/owner/payments?view=outstanding', actionLabel: 'View dues' },
    unrenewed.length && { id: 'expiring', tone: 'warning' as const, title: `${unrenewed.length} ${unrenewed.length === 1 ? 'membership ends' : 'memberships end'} within ${EXPIRING_WITHIN_DAYS} days`, detail: 'No renewal booked yet.', href: '/owner/members?status=expiring', actionLabel: 'See members' },
    inactive.length && { id: 'inactive', tone: 'info' as const, title: `${inactive.length} active ${inactive.length === 1 ? 'member has' : 'members have'} not visited in 2 weeks`, detail: 'A quick call or message can prevent a cancellation.', href: '/owner/attendance?view=stats', actionLabel: 'See list' },
  ].filter((alert): alert is DashboardAlert => Boolean(alert))

  return respond({
    totalMembers: members.length,
    activeMemberships: members.filter((member) => isActiveOn(termsByMember.get(member.id) ?? [], onDate)).length,
    revenueThisMonth: money(revenueThisMonth),
    revenueLastMonthToDate: money(revenueBetween(`${monthKey(lastMonthSameDay)}-01`, lastMonthSameDay)),
    newMembersThisMonth: data.memberships.filter((term) => term.kind === 'new' && term.startDate >= `${month}-01` && term.startDate <= onDate).length,
    retention: { startActive: activeThen.length, retained: retainedNow.length, rate: activeThen.length ? retainedNow.length / activeThen.length : null },
    renewals: { ended: endedTerms.length, renewed: renewedTerms.length, rate: endedTerms.length ? renewedTerms.length / endedTerms.length : null },
    outstandingList: balances
      .map(({ term, balance }) => ({ memberId: term.memberId, name: memberFullName(memberById.get(term.memberId) ?? { firstName: 'Unknown', lastName: '' }), planName: planName(term.planId), due: balance.due, isOverdue: balance.isOverdue }))
      .sort((a, b) => Number(b.isOverdue) - Number(a.isOverdue) || b.due.amountMinor - a.due.amountMinor)
      .slice(0, 5),
    pendingReview: { count: underReview.length, total: money(underReview.reduce((sum, payment) => sum + payment.amount.amountMinor, 0)) },
    outstanding: { count: balances.length, total: money(balances.reduce((sum, row) => sum + row.balance.due.amountMinor, 0)), overdueCount: overdue.length },
    checkInsToday: todayRecords.length,
    insideNow: todayRecords.filter((record) => record.checkOutAt === null).length,
    expiring: expiring.sort((a, b) => a.daysLeft - b.daysLeft),
    revenueTrend: yearBack.map((start) => {
      const end = monthKey(start) === month ? onDate : addDays(addMonths(start, 1), -1)
      return { month: monthKey(start), revenue: revenueBetween(start, end) }
    }),
    membershipGrowth: monthsBack.map((start) => {
      const end = monthKey(start) === month ? onDate : addDays(addMonths(start, 1), -1)
      return {
        month: monthKey(start),
        active: data.members.filter((member) => !(member.archivedAt && member.archivedAt.slice(0, 10) <= end) && isActiveOn(termsByMember.get(member.id) ?? [], end)).length,
        joined: data.memberships.filter((term) => term.kind === 'new' && term.startDate >= start && term.startDate <= end).length,
      }
    }),
    attendanceTrend: Array.from({ length: 14 }, (_, index) => {
      const date = addDays(onDate, index - 13)
      return { date, visits: data.attendance.filter((record) => localDateOf(record.checkInAt) === date).length }
    }),
    busyHours,
    recentActivity,
    alerts,
  })
}
