import type { IsoDate, Money } from '@/types/common'
import type { Membership, Payment, PaymentStatus } from '@/types/gym'

/**
 * Payment rules. Pure functions: no data access, no React.
 *
 * Only `paid` payments count as money received. A screenshot or a member's claim is not
 * settlement: a manual transfer stays `under_review` until the owner confirms the money
 * actually reached the account.
 */

export interface MembershipBalance {
  /** Agreed price of the term. */
  price: Money
  /** Confirmed payments. */
  paid: Money
  /** Submitted but not yet verified. Still owed until approved. */
  underReview: Money
  /** price - paid, never below zero. */
  due: Money
  /** Due and the term has already started. */
  isOverdue: boolean
}

export function membershipBalance(membership: Membership, payments: Payment[], onDate: IsoDate): MembershipBalance {
  const forTerm = payments.filter((payment) => payment.membershipId === membership.id)
  const sum = (status: PaymentStatus) =>
    forTerm.filter((payment) => payment.status === status).reduce((total, payment) => total + payment.amount.amountMinor, 0)
  const currency = membership.price.currency
  const paid = sum('paid')
  const due = Math.max(0, membership.price.amountMinor - paid)
  return {
    price: membership.price,
    paid: { amountMinor: paid, currency },
    underReview: { amountMinor: sum('under_review') + sum('pending'), currency },
    due: { amountMinor: due, currency },
    isOverdue: due > 0 && membership.startDate <= onDate,
  }
}

/** Price after a percentage discount, rounded to whole minor units. */
export function applyDiscount(price: Money, discountPercent: number): Money {
  return { amountMinor: Math.round(price.amountMinor * (1 - discountPercent / 100)), currency: price.currency }
}

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  pending: 'Processing',
  under_review: 'Needs review',
  paid: 'Paid',
  rejected: 'Rejected',
  failed: 'Failed',
}
