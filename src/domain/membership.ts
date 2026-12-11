import { daysBetween } from '@/lib/dates'
import type { IsoDate } from '@/types/common'
import type { Membership, MembershipStatus } from '@/types/gym'

/**
 * Business rules for memberships. Pure functions with no data access, so they work the
 * same with mock data today and Supabase later, and are easy to unit test.
 */

/** A membership counts as "expiring" when this many days or fewer remain. */
export const EXPIRING_WITHIN_DAYS = 7

export function getMembershipStatus(membership: Membership, onDate: IsoDate): MembershipStatus {
  if (onDate < membership.startDate) return 'upcoming'
  if (onDate > membership.endDate) return 'expired'
  return daysRemaining(membership, onDate) <= EXPIRING_WITHIN_DAYS ? 'expiring' : 'active'
}

/** Days left including today. 0 once expired. */
export function daysRemaining(membership: Membership, onDate: IsoDate): number {
  return Math.max(0, daysBetween(onDate, membership.endDate) + 1)
}

/**
 * The membership that matters for a member on a date: the one covering that date,
 * otherwise the most recent past one. Upcoming renewals are ignored here.
 */
export function currentMembership(memberships: Membership[], onDate: IsoDate): Membership | undefined {
  const started = memberships.filter((membership) => membership.startDate <= onDate)
  return started.sort((a, b) => b.startDate.localeCompare(a.startDate))[0]
}
