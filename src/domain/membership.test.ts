import { describe, expect, it } from 'vitest'
import type { Membership, Payment } from '@/types/gym'
import { currentMembership, daysRemaining, getMembershipStatus } from './membership'
import { applyDiscount, membershipBalance } from './payments'

const term = (id: string, startDate: string, endDate: string, amountMinor = 250000): Membership =>
  ({ id, memberId: 'm', planId: 'p', startDate, endDate, price: { amountMinor, currency: 'INR' }, kind: 'new', createdAt: '2026-01-01T00:00:00+05:30' }) as Membership

const payment = (status: Payment['status'], amountMinor: number): Payment =>
  ({ id: `${status}-${amountMinor}`, membershipId: 't', status, amount: { amountMinor, currency: 'INR' } }) as Payment

describe('membership expiry', () => {
  const t = term('t', '2026-12-01', '2026-12-31')
  it('counts days remaining including today, never below zero', () => {
    expect(daysRemaining(t, '2026-12-31')).toBe(1)
    expect(daysRemaining(t, '2026-12-25')).toBe(7)
    expect(daysRemaining(t, '2027-01-05')).toBe(0)
  })

  it('moves through upcoming, active, expiring and expired', () => {
    expect(getMembershipStatus(t, '2026-11-30')).toBe('upcoming')
    expect(getMembershipStatus(t, '2026-12-10')).toBe('active')
    expect(getMembershipStatus(t, '2026-12-25')).toBe('expiring')
    expect(getMembershipStatus(t, '2027-01-01')).toBe('expired')
  })

  it('picks the term covering the date and ignores booked renewals', () => {
    const terms = [term('old', '2026-11-01', '2026-11-30'), term('now', '2026-12-01', '2026-12-31'), term('next', '2027-01-01', '2027-01-31')]
    expect(currentMembership(terms, '2026-12-10')?.id).toBe('now')
    expect(currentMembership(terms, '2026-10-01')).toBeUndefined()
  })
})

describe('payment status and balance', () => {
  it('counts only paid payments as received; under review is still owed', () => {
    const balance = membershipBalance(term('t', '2026-12-01', '2026-12-31'), [payment('paid', 100000), payment('under_review', 150000), payment('rejected', 50000)], '2026-12-10')
    expect(balance.paid.amountMinor).toBe(100000)
    expect(balance.underReview.amountMinor).toBe(150000)
    expect(balance.due.amountMinor).toBe(150000)
    expect(balance.isOverdue).toBe(true)
  })

  it('is not overdue before the term starts and never owes below zero', () => {
    const balance = membershipBalance(term('t', '2027-01-01', '2027-01-31'), [payment('paid', 300000)], '2026-12-10')
    expect(balance.due.amountMinor).toBe(0)
    expect(balance.isOverdue).toBe(false)
  })

  it('rounds discounts to whole minor units', () => {
    expect(applyDiscount({ amountMinor: 99999, currency: 'INR' }, 10)).toEqual({ amountMinor: 89999, currency: 'INR' })
  })
})
