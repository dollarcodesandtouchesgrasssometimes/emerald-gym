import type { IsoDate } from '@/types/common'

/**
 * Calendar-date arithmetic on 'YYYY-MM-DD' strings, done in UTC so daylight-saving
 * changes and the viewer's timezone can never shift a date.
 */

export function toIsoDate(date: Date): IsoDate {
  return date.toISOString().slice(0, 10)
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return toIsoDate(result)
}

export function addMonths(date: IsoDate, months: number): IsoDate {
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCMonth(result.getUTCMonth() + months)
  return toIsoDate(result)
}

/** Whole days from `from` to `to`. Negative when `to` is earlier. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  const milliseconds = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)
  return Math.round(milliseconds / 86_400_000)
}

/** 'YYYY-MM' month key, used to group by month. */
export function monthKey(date: IsoDate): string {
  return date.slice(0, 7)
}

/** 0 = Sunday ... 6 = Saturday. */
export function dayOfWeek(date: IsoDate): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

/** The seven dates of the week containing `date`, starting on `weekStartsOn`. */
export function weekDates(date: IsoDate, weekStartsOn: number): IsoDate[] {
  const start = addDays(date, -((dayOfWeek(date) - weekStartsOn + 7) % 7))
  return Array.from({ length: 7 }, (_, index) => addDays(start, index))
}
