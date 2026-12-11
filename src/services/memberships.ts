import { usesSupabase } from '@/config/data-source'
import { getMembershipStatus } from '@/domain/membership'
import { applyDiscount, membershipBalance, type MembershipBalance } from '@/domain/payments'
import { createErrors, isBlank, isIsoDate } from '@/domain/validation'
import { nowIso, today } from '@/lib/clock'
import { addDays, addMonths } from '@/lib/dates'
import type { Id, IsoDate, Money, PaymentMethod } from '@/types/common'
import type { Membership, MembershipPlan, MembershipStatus } from '@/types/gym'
import { db, mutate, newId } from './mock-db'
import { perform, respond, ServiceError } from './mock-latency'
import { createPaymentRecord, recordPayment } from './payments'
import { isActiveOn, memberFullName } from './shared'

/** Membership plans and membership terms (assignment, renewal, history). */

export function listMembershipPlans(): Promise<MembershipPlan[]> {
  return respond(db().membershipPlans)
}

export interface PlanWithStats extends MembershipPlan {
  /** Members whose current term is on this plan. */
  activeMembers: { id: Id; name: string; endDate: IsoDate }[]
  totalSold: number
  /** Confirmed revenue from this plan, all time. */
  revenue: Money
  /** Share of all terms sold in the last 12 months, 0-1. */
  shareLastYear: number
}

export function listPlansWithStats(): Promise<PlanWithStats[]> {
  const data = db()
  const onDate = today()
  const yearAgo = addMonths(onDate, -12)
  const recent = data.memberships.filter((membership) => membership.startDate >= yearAgo && membership.startDate <= onDate)
  const membersById = new Map(data.members.map((member) => [member.id, member]))
  const plans = data.membershipPlans.map((plan) => {
    const terms = data.memberships.filter((membership) => membership.planId === plan.id)
    const termIds = new Set(terms.map((term) => term.id))
    const activeMembers = terms
      .filter((term) => term.startDate <= onDate && onDate <= term.endDate)
      .flatMap((term) => {
        const member = membersById.get(term.memberId)
        return member && !member.archivedAt ? [{ id: member.id, name: memberFullName(member), endDate: term.endDate }] : []
      })
      .sort((a, b) => a.name.localeCompare(b.name))
    const revenue = data.payments
      .filter((payment) => payment.status === 'paid' && termIds.has(payment.membershipId))
      .reduce((sum, payment) => sum + payment.amount.amountMinor, 0)
    return {
      ...plan,
      activeMembers,
      totalSold: terms.length,
      revenue: { amountMinor: revenue, currency: plan.price.currency },
      shareLastYear: recent.length ? recent.filter((term) => term.planId === plan.id).length / recent.length : 0,
    }
  })
  return respond(plans)
}

export interface PlanInput {
  name: string
  durationMonths: number
  /** Major units, as typed in the form. */
  priceMajor: number
  currency: string
  discountPercent: number
  description: string
  benefits: string[]
}

export function validatePlanInput(input: PlanInput, plans: MembershipPlan[], editingId?: Id): Record<string, string> {
  const check = createErrors()
  if (isBlank(input.name)) check.add('name', 'Enter a plan name.')
  else if (plans.some((plan) => plan.id !== editingId && plan.name.trim().toLowerCase() === input.name.trim().toLowerCase())) {
    check.add('name', 'Another plan already has this name.')
  }
  if (!Number.isInteger(input.durationMonths) || input.durationMonths < 1 || input.durationMonths > 36) {
    check.add('durationMonths', 'Duration must be 1 to 36 months.')
  }
  if (!Number.isFinite(input.priceMajor) || input.priceMajor <= 0) check.add('price', 'Enter a price above zero.')
  if (!Number.isFinite(input.discountPercent) || input.discountPercent < 0 || input.discountPercent > 90) {
    check.add('discountPercent', 'Discount must be between 0 and 90%.')
  }
  if (input.benefits.length > 12) check.add('benefits', 'Keep it to 12 benefits or fewer.')
  return check.errors
}

export function savePlan(input: PlanInput, toMinor: (major: number) => number, planId?: Id): Promise<MembershipPlan> {
  return perform(() => {
    const errors = validatePlanInput(input, db().membershipPlans, planId)
    if (Object.keys(errors).length) throw new ServiceError('Please fix the highlighted fields.', errors)
    return mutate((draft) => {
      const values = {
        name: input.name.trim(),
        durationMonths: input.durationMonths,
        price: { amountMinor: toMinor(input.priceMajor), currency: input.currency },
        discountPercent: input.discountPercent,
        description: input.description.trim(),
        benefits: input.benefits.map((benefit) => benefit.trim()).filter(Boolean),
      }
      if (planId) {
        const plan = draft.membershipPlans.find((item) => item.id === planId)
        if (!plan) throw new ServiceError('This plan no longer exists.')
        Object.assign(plan, values)
        return plan
      }
      const plan: MembershipPlan = { id: newId('plan'), ...values, isActive: true, createdAt: nowIso() }
      draft.membershipPlans.push(plan)
      return plan
    })
  })
}

/** Inactive plans cannot be sold; existing memberships on them stay valid. */
export function setPlanActive(planId: Id, isActive: boolean): Promise<void> {
  return perform(() =>
    mutate((draft) => {
      const plan = draft.membershipPlans.find((item) => item.id === planId)
      if (!plan) throw new ServiceError('This plan no longer exists.')
      if (!isActive && draft.membershipPlans.filter((item) => item.isActive).length === 1) {
        throw new ServiceError('Keep at least one active plan so new members can join.')
      }
      plan.isActive = isActive
    }),
  )
}

// --- Membership terms -------------------------------------------------------------

export interface MembershipWithDetails extends Membership {
  plan: MembershipPlan | null
  status: MembershipStatus
  balance: MembershipBalance
}

export function listMembershipsForMember(memberId: Id): Promise<MembershipWithDetails[]> {
  const data = db()
  const onDate = today()
  const payments = data.payments.filter((payment) => payment.memberId === memberId)
  return respond(
    data.memberships
      .filter((membership) => membership.memberId === memberId)
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .map((membership) => ({
        ...membership,
        plan: data.membershipPlans.find((plan) => plan.id === membership.planId) ?? null,
        status: getMembershipStatus(membership, onDate),
        balance: membershipBalance(membership, payments, onDate),
      })),
  )
}

/**
 * The default start date for a new term: the day after the member's latest term ends
 * (a renewal), or today if they have no running term.
 */
export function suggestedStartDate(memberId: Id): IsoDate {
  const onDate = today()
  const latestEnd = db()
    .memberships.filter((membership) => membership.memberId === memberId)
    .reduce<IsoDate | null>((latest, membership) => (!latest || membership.endDate > latest ? membership.endDate : latest), null)
  return latestEnd && latestEnd >= onDate ? addDays(latestEnd, 1) : onDate
}

export interface AssignMembershipInput {
  memberId: Id
  planId: Id
  startDate: IsoDate
  discountPercent: number
  /** Record a payment for the full price right away. */
  payment: null | { method: PaymentMethod; reference: string; settlementVerified: boolean }
}

/** Sells a plan to a member: creates the term and, optionally, its payment. */
export async function assignMembership(input: AssignMembershipInput): Promise<Membership> {
  if (usesSupabase && input.payment) {
    // Real backend: payments are written only by the record_payment database function.
    const membership = await assignMembership({ ...input, payment: null })
    const { method, reference, settlementVerified } = input.payment
    await recordPayment({ membershipId: membership.id, amountMajor: 0, method, reference, settlementVerified, notes: '' }, () => membership.price.amountMinor)
    return membership
  }
  return perform(() => {
    const data = db()
    const member = data.members.find((item) => item.id === input.memberId)
    const plan = data.membershipPlans.find((item) => item.id === input.planId)
    const check = createErrors()
    if (!member) throw new ServiceError('This member no longer exists.')
    if (member.archivedAt) throw new ServiceError('Restore this member before selling a plan.')
    if (!plan) check.add('planId', 'Choose a plan.')
    else if (!plan.isActive) check.add('planId', 'This plan is inactive and cannot be sold.')
    if (!isIsoDate(input.startDate)) check.add('startDate', 'Choose a start date.')
    if (input.discountPercent < 0 || input.discountPercent > 90) check.add('discountPercent', 'Discount must be between 0 and 90%.')
    if (!check.ok || !plan) throw new ServiceError('Please fix the highlighted fields.', check.errors)

    const terms = data.memberships.filter((membership) => membership.memberId === input.memberId)
    const endDate = addDays(addMonths(input.startDate, plan.durationMonths), -1)
    const overlap = terms.find((term) => term.startDate <= endDate && input.startDate <= term.endDate)
    if (overlap) {
      throw new ServiceError(`This overlaps an existing term (${overlap.startDate} to ${overlap.endDate}). Start after ${overlap.endDate}.`, {
        startDate: 'Overlaps an existing membership.',
      })
    }

    return mutate((draft) => {
      const membership: Membership = {
        id: newId('ms'),
        memberId: input.memberId,
        planId: plan.id,
        startDate: input.startDate,
        endDate,
        price: applyDiscount(plan.price, input.discountPercent),
        kind: terms.length ? 'renewal' : 'new',
        createdAt: nowIso(),
      }
      draft.memberships.push(membership)
      if (input.payment) {
        draft.payments.push(
          createPaymentRecord(draft, {
            membership,
            amount: membership.price,
            method: input.payment.method,
            reference: input.payment.reference,
            settlementVerified: input.payment.settlementVerified,
            notes: '',
          }),
        )
      }
      return membership
    })
  })
}

/** Members who currently hold a running term (used by announcements, automations, analytics). */
export function activeMemberIds(onDate = today()): Set<Id> {
  const data = db()
  const termsByMember = new Map<Id, Membership[]>()
  for (const membership of data.memberships) termsByMember.set(membership.memberId, [...(termsByMember.get(membership.memberId) ?? []), membership])
  return new Set(data.members.filter((member) => !member.archivedAt && isActiveOn(termsByMember.get(member.id) ?? [], onDate)).map((member) => member.id))
}
