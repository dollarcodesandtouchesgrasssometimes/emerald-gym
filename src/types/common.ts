/** Shared primitive types used across the domain model. */

/** Record identifier. Strings now; Supabase will use UUIDs, which are also strings. */
export type Id = string

/** A calendar date with no time or timezone, e.g. '2026-12-10' (birthdays, plan start dates). */
export type IsoDate = string

/** An exact moment in time in ISO 8601 with offset, e.g. '2026-12-10T06:30:00+05:30'. */
export type IsoDateTime = string

/** ISO 4217 currency code, e.g. 'INR', 'USD'. */
export type CurrencyCode = string

/**
 * Money is stored as an integer number of the currency's minor unit
 * (paise for INR, cents for USD) to avoid floating-point rounding errors:
 * 0.1 + 0.2 !== 0.3 in JavaScript, but 10 + 20 === 30.
 */
export interface Money {
  amountMinor: number
  currency: CurrencyCode
}

/** How money was paid. Cash and UPI/bank are manual; card and wallet go through a gateway. */
export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'card' | 'wallet'

/** Visual tone of a status indicator. Mapped to design tokens in StatusBadge. */
export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'
