import { membershipBalance } from '@/domain/payments'
import { localDateOf, today } from '@/lib/clock'
import { addDays, addMonths, daysBetween, monthKey } from '@/lib/dates'
import { getSettings } from '@/store/settings'
import type { Id, IsoDate, Money, PaymentMethod } from '@/types/common'
import type { ExpenseCategory, Membership } from '@/types/gym'
import { db, type MockDatabase } from './mock-db'
import { respond } from './mock-latency'
import { isActiveOn } from './shared'

/**
 * Reports, calculated from the same records every other screen uses (no hardcoded
 * statistics). Revenue is cash-basis: confirmed payments on the day they were confirmed.
 * Profit is an ESTIMATE: revenue minus recorded expenses, before tax and depreciation.
 */

export interface MonthPoint {
  month: string // 'YYYY-MM'
  revenue: number // minor units
  expenses: number
  profit: number
  newMembers: number
  renewals: number
  activeAtEnd: number
  visits: number
}

export interface AnalyticsReport {
  from: IsoDate
  to: IsoDate
  currency: string
  revenue: Money
  expenses: Money
  profit: Money
  /** Same-length period immediately before, for comparison. */
  previous: { revenue: Money; expenses: Money; profit: Money; newMembers: number; visits: number }
  months: MonthPoint[]
  newMembers: number
  renewals: number
  /** Terms that ended in the range (before today). */
  endedTerms: number
  renewedTerms: number
  /** renewed / ended, 0-1. Null when nothing ended. */
  renewalRate: number | null
  /** Members active on `from` who are still active on `to` (or today if earlier). */
  retention: { startActive: number; retained: number; rate: number | null }
  activeNow: number
  visits: number
  averageVisitsPerDay: number
  /** First day with check-in records; earlier months show no attendance because none was recorded. */
  attendanceSince: IsoDate | null
  revenueByPlan: { label: string; amount: number }[]
  revenueByMethod: { method: PaymentMethod; amount: number }[]
  expensesByCategory: { category: ExpenseCategory; amount: number }[]
  outstanding: Money
}

function sumRevenue(data: MockDatabase, from: IsoDate, to: IsoDate): number {
  return data.payments
    .filter((payment) => payment.status === 'paid' && payment.paidAt && localDateOf(payment.paidAt) >= from && localDateOf(payment.paidAt) <= to)
    .reduce((sum, payment) => sum + payment.amount.amountMinor, 0)
}

function sumExpenses(data: MockDatabase, from: IsoDate, to: IsoDate): number {
  return data.expenses.filter((expense) => expense.spentOn >= from && expense.spentOn <= to).reduce((sum, expense) => sum + expense.amount.amountMinor, 0)
}

function activeCount(termsByMember: Map<Id, Membership[]>, archived: Map<Id, string | null>, date: IsoDate): number {
  let count = 0
  for (const [memberId, terms] of termsByMember) {
    const archivedAt = archived.get(memberId)
    if (archivedAt && archivedAt.slice(0, 10) <= date) continue
    if (isActiveOn(terms, date)) count++
  }
  return count
}

export function getAnalytics(from: IsoDate, to: IsoDate): Promise<AnalyticsReport> {
  const data = db()
  const onDate = today()
  const currency = getSettings().regional.currency
  const money = (amountMinor: number): Money => ({ amountMinor, currency })
  const termsByMember = new Map<Id, Membership[]>()
  for (const term of data.memberships) termsByMember.set(term.memberId, [...(termsByMember.get(term.memberId) ?? []), term])
  const archived = new Map(data.members.map((member) => [member.id, member.archivedAt]))

  const inRange = (date: IsoDate) => date >= from && date <= to
  const attendanceSince = data.attendance.reduce<IsoDate | null>((first, record) => {
    const date = localDateOf(record.checkInAt)
    return first === null || date < first ? date : first
  }, null)
  const lengthDays = daysBetween(from, to) + 1
  const prevTo = addDays(from, -1)
  const prevFrom = addDays(prevTo, -(lengthDays - 1))
  const visitsBetween = (start: IsoDate, end: IsoDate) =>
    data.attendance.filter((record) => {
      const date = localDateOf(record.checkInAt)
      return date >= start && date <= end
    }).length
  const newBetween = (start: IsoDate, end: IsoDate) => data.memberships.filter((term) => term.kind === 'new' && term.startDate >= start && term.startDate <= end).length

  // Month buckets covering the range.
  const months: MonthPoint[] = []
  for (let cursor = `${monthKey(from)}-01`; cursor <= to; cursor = addMonths(cursor, 1)) {
    const start = cursor < from ? from : cursor
    const monthEnd = addDays(addMonths(cursor, 1), -1)
    const end = monthEnd > to ? to : monthEnd
    const revenue = sumRevenue(data, start, end)
    const expenses = sumExpenses(data, start, end)
    months.push({
      month: monthKey(cursor),
      revenue,
      expenses,
      profit: revenue - expenses,
      newMembers: newBetween(start, end),
      renewals: data.memberships.filter((term) => term.kind === 'renewal' && term.startDate >= start && term.startDate <= end).length,
      activeAtEnd: activeCount(termsByMember, archived, end > onDate ? onDate : end),
      visits: visitsBetween(start, end),
    })
  }

  const ended = data.memberships.filter((term) => inRange(term.endDate) && term.endDate < onDate)
  const renewed = ended.filter((term) => (termsByMember.get(term.memberId) ?? []).some((other) => other.startDate > term.endDate))
  const retentionEnd = to > onDate ? onDate : to
  const startActiveIds = [...termsByMember].filter(([, terms]) => isActiveOn(terms, from)).map(([id]) => id)
  const retained = startActiveIds.filter((id) => isActiveOn(termsByMember.get(id) ?? [], retentionEnd) && !(archived.get(id) && (archived.get(id) ?? '').slice(0, 10) <= retentionEnd))

  const paidInRange = data.payments.filter((payment) => payment.status === 'paid' && payment.paidAt && inRange(localDateOf(payment.paidAt)))
  const planOfTerm = new Map(data.memberships.map((term) => [term.id, term.planId]))
  const planName = new Map(data.membershipPlans.map((plan) => [plan.id, plan.name]))
  const group = <K extends string>(items: { key: K; amount: number }[]) => {
    const totals = new Map<K, number>()
    for (const item of items) totals.set(item.key, (totals.get(item.key) ?? 0) + item.amount)
    return [...totals].sort((a, b) => b[1] - a[1])
  }

  const revenue = sumRevenue(data, from, to)
  const expenses = sumExpenses(data, from, to)
  const prevRevenue = sumRevenue(data, prevFrom, prevTo)
  const prevExpenses = sumExpenses(data, prevFrom, prevTo)
  const visits = visitsBetween(from, to)
  const outstanding = data.memberships
    .filter((term) => !archived.get(term.memberId))
    .reduce((sum, term) => sum + membershipBalance(term, data.payments, onDate).due.amountMinor, 0)

  return respond({
    from,
    to,
    currency,
    revenue: money(revenue),
    expenses: money(expenses),
    profit: money(revenue - expenses),
    previous: { revenue: money(prevRevenue), expenses: money(prevExpenses), profit: money(prevRevenue - prevExpenses), newMembers: newBetween(prevFrom, prevTo), visits: visitsBetween(prevFrom, prevTo) },
    months,
    newMembers: newBetween(from, to),
    renewals: data.memberships.filter((term) => term.kind === 'renewal' && inRange(term.startDate)).length,
    endedTerms: ended.length,
    renewedTerms: renewed.length,
    renewalRate: ended.length ? renewed.length / ended.length : null,
    retention: { startActive: startActiveIds.length, retained: retained.length, rate: startActiveIds.length ? retained.length / startActiveIds.length : null },
    activeNow: activeCount(termsByMember, archived, onDate),
    visits,
    averageVisitsPerDay: visits / Math.max(1, daysBetween(attendanceSince && attendanceSince > from ? attendanceSince : from, to > onDate ? onDate : to) + 1),
    attendanceSince,
    revenueByPlan: group(paidInRange.map((payment) => ({ key: planName.get(planOfTerm.get(payment.membershipId) ?? '') ?? 'Other', amount: payment.amount.amountMinor }))).map(([label, amount]) => ({ label, amount })),
    revenueByMethod: group(paidInRange.map((payment) => ({ key: payment.method, amount: payment.amount.amountMinor }))).map(([method, amount]) => ({ method, amount })),
    expensesByCategory: group(data.expenses.filter((expense) => inRange(expense.spentOn)).map((expense) => ({ key: expense.category, amount: expense.amount.amountMinor }))).map(([category, amount]) => ({ category, amount })),
    outstanding: money(outstanding),
  })
}
