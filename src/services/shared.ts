import { currentMembership, daysRemaining, getMembershipStatus } from '@/domain/membership'
import { membershipBalance } from '@/domain/payments'
import { today } from '@/lib/clock'
import { formatPersonName } from '@/lib/format'
import { ServiceError } from './mock-latency'
import type { Id, IsoDateTime, Money } from '@/types/common'
import type { Member, Membership, MembershipPlan, MembershipStatus } from '@/types/gym'
import type { MockDatabase } from './mock-db'

/**
 * Read helpers shared by several services (internal to `services/`). With a database,
 * most of these become SQL joins or views.
 */

export interface MemberSummary extends Member {
  fullName: string
  membership: Membership | null
  plan: MembershipPlan | null
  /** Null for members who never had a membership. */
  status: MembershipStatus | null
  daysRemaining: number
  /** A renewal that starts after the current term. */
  upcoming: Membership | null
  /** Unpaid amount across all terms. */
  balanceDue: Money | null
  lastVisitAt: IsoDateTime | null
  trainerName: string | null
}

export function memberFullName(member: Pick<Member, 'firstName' | 'lastName'>): string {
  return formatPersonName(member)
}

/** Builds lookups once per call instead of searching arrays for every member. */
export function createLookups(data: MockDatabase) {
  const termsByMember = new Map<Id, Membership[]>()
  for (const membership of data.memberships) termsByMember.set(membership.memberId, [...(termsByMember.get(membership.memberId) ?? []), membership])
  const lastVisit = new Map<Id, IsoDateTime>()
  for (const record of data.attendance) {
    const previous = lastVisit.get(record.memberId)
    if (!previous || record.checkInAt > previous) lastVisit.set(record.memberId, record.checkInAt)
  }
  return {
    termsByMember,
    lastVisit,
    plans: new Map(data.membershipPlans.map((plan) => [plan.id, plan])),
    members: new Map(data.members.map((member) => [member.id, member])),
    trainers: new Map(data.trainers.map((trainer) => [trainer.id, trainer])),
  }
}

export function summarizeMember(member: Member, data: MockDatabase, lookups = createLookups(data)): MemberSummary {
  const onDate = today()
  const terms = lookups.termsByMember.get(member.id) ?? []
  const membership = currentMembership(terms, onDate) ?? null
  const upcoming = terms.filter((term) => term.startDate > onDate).sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null
  const memberPayments = data.payments.filter((payment) => payment.memberId === member.id)
  const due = terms.reduce((total, term) => total + membershipBalance(term, memberPayments, onDate).due.amountMinor, 0)
  const trainer = member.trainerId ? lookups.trainers.get(member.trainerId) : undefined
  return {
    ...member,
    fullName: memberFullName(member),
    membership,
    plan: membership ? (lookups.plans.get(membership.planId) ?? null) : null,
    status: membership ? getMembershipStatus(membership, onDate) : null,
    daysRemaining: membership ? daysRemaining(membership, onDate) : 0,
    upcoming,
    balanceDue: terms.length ? { amountMinor: due, currency: terms[0].price.currency } : null,
    lastVisitAt: lookups.lastVisit.get(member.id) ?? null,
    trainerName: trainer ? memberFullName(trainer) : null,
  }
}

/** Active = holds a membership covering today (including ones about to expire). */
export function isActiveOn(terms: Membership[], date: string): boolean {
  return terms.some((term) => term.startDate <= date && date <= term.endDate)
}

/**
 * The member a member-portal call is made for. Every member-side service checks it, so a
 * screen can only read or change that member's own records. This is an ownership check
 * in the demo, not security: real protection comes from authentication and database rules.
 */
export function requireMember(data: MockDatabase, memberId: Id): Member {
  const member = data.members.find((item) => item.id === memberId)
  if (!member || member.archivedAt) throw new ServiceError('Your member account was not found. Please contact the front desk.')
  return member
}
