import { getSettings } from '@/store/settings'
import type { CurrencyCode, IsoDate, IsoDateTime, Money } from '@/types/common'

/**
 * Formatting helpers. Every number, amount and date shown to users goes through
 * these, so changing locale, currency or timezone in Settings updates the whole app.
 *
 * `Intl` formatters are relatively expensive to create, so they are cached.
 */

/** Live regional settings (locale, currency, timezone). */
const regional = () => getSettings().regional

const formatterCache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>()

function cached<T extends Intl.NumberFormat | Intl.DateTimeFormat>(key: string, create: () => T): T {
  let formatter = formatterCache.get(key)
  if (!formatter) {
    formatter = create()
    formatterCache.set(key, formatter)
  }
  return formatter as T
}

function currencyFormatter(currency: CurrencyCode, compact: boolean): Intl.NumberFormat {
  return cached(`currency:${regional().locale}:${currency}:${compact}`, () =>
    new Intl.NumberFormat(regional().locale, {
      style: 'currency',
      currency,
      ...(compact ? { notation: 'compact', maximumFractionDigits: 1 } : {}),
    }),
  )
}

/**
 * How many minor units make one major unit: 100 for INR/USD, 1 for JPY, 1000 for KWD.
 * Read from Intl so we never hardcode per-currency rules.
 */
export function minorUnitFactor(currency: CurrencyCode): number {
  const digits = currencyFormatter(currency, false).resolvedOptions().maximumFractionDigits ?? 2
  return 10 ** digits
}

/** Converts a typed amount (major units, e.g. 2500.50) to integer minor units for the currency. */
export function toMinorUnits(amountMajor: number, currency: CurrencyCode = regional().currency): number {
  return Math.round(amountMajor * minorUnitFactor(currency))
}

/** Converts minor units back to a number for an input field, e.g. 250050 -> 2500.5. */
export function toMajorUnits(value: Money): number {
  return value.amountMinor / minorUnitFactor(value.currency)
}

/** Creates a Money value from a major-unit amount, e.g. money(2500) = ₹2,500.00 in INR. */
export function money(amountMajor: number, currency: CurrencyCode = regional().currency): Money {
  return { amountMinor: Math.round(amountMajor * minorUnitFactor(currency)), currency }
}

export function addMoney(values: Money[], currency: CurrencyCode = regional().currency): Money {
  const mismatch = values.find((value) => value.currency !== currency)
  if (mismatch) throw new Error(`Cannot add ${mismatch.currency} to ${currency}.`)
  return { amountMinor: values.reduce((sum, value) => sum + value.amountMinor, 0), currency }
}

interface FormatMoneyOptions {
  /** Short form for charts and stat tiles: ₹1.2L, $3.4K. */
  compact?: boolean
  /** Drop ".00" on whole amounts. Default true. */
  hideZeroDecimals?: boolean
}

/** Formats money in the business locale: ₹2,500 / $2,500 / €2.500 / ¥2,500. */
export function formatMoney(value: Money, { compact = false, hideZeroDecimals = true }: FormatMoneyOptions = {}): string {
  const major = value.amountMinor / minorUnitFactor(value.currency)
  if (!compact && hideZeroDecimals && Number.isInteger(major)) {
    return cached(`currency-whole:${regional().locale}:${value.currency}`, () =>
      new Intl.NumberFormat(regional().locale, {
        style: 'currency',
        currency: value.currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }),
    ).format(major)
  }
  return currencyFormatter(value.currency, compact).format(major)
}

export function formatNumber(value: number, options: Intl.NumberFormatOptions = {}): string {
  return cached(`number:${regional().locale}:${JSON.stringify(options)}`, () =>
    new Intl.NumberFormat(regional().locale, options),
  ).format(value)
}

export function formatPercent(ratio: number): string {
  return formatNumber(ratio, { style: 'percent', maximumFractionDigits: 0 })
}

/**
 * Formats a calendar date ('2026-12-10'). Calendar dates have no timezone, so they are
 * parsed and formatted in UTC; otherwise a viewer west of UTC would see the previous day.
 */
export function formatDate(date: IsoDate, style: 'short' | 'medium' | 'long' = 'medium'): string {
  // Optional dates (a member's date of birth) arrive as '' from the database mapping;
  // Intl throws "Invalid time value" on them, which used to crash whole screens.
  if (!date) return ''
  const options: Intl.DateTimeFormatOptions =
    style === 'short'
      ? { day: 'numeric', month: 'short' }
      : style === 'medium'
        ? { day: 'numeric', month: 'short', year: 'numeric' }
        : { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
  return cached(`date:${regional().locale}:${style}`, () =>
    new Intl.DateTimeFormat(regional().locale, { ...options, timeZone: 'UTC' }),
  ).format(new Date(`${date}T00:00:00Z`))
}

/** Formats an exact moment in the business timezone, e.g. "10 Dec 2026, 6:30 am". */
export function formatDateTime(value: IsoDateTime, style: 'time' | 'datetime' = 'datetime'): string {
  const options: Intl.DateTimeFormatOptions =
    style === 'time'
      ? { hour: 'numeric', minute: '2-digit' }
      : { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }
  return cached(`datetime:${regional().locale}:${regional().timeZone}:${style}`, () =>
    new Intl.DateTimeFormat(regional().locale, { ...options, timeZone: regional().timeZone }),
  ).format(new Date(value))
}

/** Short weekday or month label for chart axes: "Mon", "Dec". */
export function formatDatePart(date: IsoDate, part: 'weekday' | 'month'): string {
  return cached(`part:${regional().locale}:${part}`, () =>
    new Intl.DateTimeFormat(regional().locale, { [part]: 'short', timeZone: 'UTC' }),
  ).format(new Date(`${date}T00:00:00Z`))
}

/** "Ananya Iyer". One place to change name order for locales that put family names first. */
export function formatPersonName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`
}
