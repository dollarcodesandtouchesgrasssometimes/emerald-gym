import { usesSupabase } from '@/config/data-source'
import { getSettings } from '@/store/settings'
import type { IsoDate, IsoDateTime } from '@/types/common'

/**
 * The app's single source of "now".
 *
 * While the app runs on mock data, the date is pinned to the day the mock data was
 * written around (10 Dec 2026, from 6 pm), and the clock then ticks forward in real time
 * from when the page loaded. Dashboards always tell a consistent story, yet new
 * check-ins and payments still get distinct times.
 * With the real backend (VITE_DATA_SOURCE=supabase) the clock is the real time.
 */
const USE_FIXED_CLOCK = !usesSupabase
// Keep in step with MOCK_TODAY in mocks/anchor.ts.
const FIXED_NOW: IsoDateTime = '2026-12-10T18:00:00+05:30'
const loadedAt = Date.now()

export function now(): Date {
  return USE_FIXED_CLOCK ? new Date(Date.parse(FIXED_NOW) + (Date.now() - loadedAt)) : new Date()
}

const timeZone = () => getSettings().regional.timeZone

// Building an Intl.DateTimeFormat is slow (milliseconds); dashboards call these helpers
// thousands of times, so keep one formatter per kind and timezone.
const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(kind: 'date' | 'hour' | 'full', options: Intl.DateTimeFormatOptions, locale: string): Intl.DateTimeFormat {
  const key = `${kind}:${timeZone()}`
  let cached = formatters.get(key)
  if (!cached) {
    cached = new Intl.DateTimeFormat(locale, { timeZone: timeZone(), ...options })
    formatters.set(key, cached)
  }
  return cached
}
const dateFormat = () => formatter('date', { year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA')
const hourFormat = () => formatter('hour', { hour: '2-digit', hourCycle: 'h23' }, 'en-GB')

/** Today's calendar date in the business timezone (not the viewer's). */
export function today(): IsoDate {
  return localDateOf(now())
}

/** Calendar date of a moment, in the business timezone. */
export function localDateOf(moment: Date | IsoDateTime): IsoDate {
  // 'en-CA' formats dates as YYYY-MM-DD, which is exactly the IsoDate shape.
  return dateFormat().format(typeof moment === 'string' ? new Date(moment) : moment)
}

/** Current hour (0-23) in the business timezone, e.g. for "Good morning". */
export function currentHour(): number {
  return Number(hourFormat().format(now()))
}

/**
 * A moment as an ISO string in the business timezone's offset, e.g.
 * '2026-12-10T18:04:12+05:30'. Keeping the local offset means the first 10 characters
 * are always the gym's local date.
 */
export function toLocalIso(moment: Date): IsoDateTime {
  const parts = Object.fromEntries(
    formatter('full', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'longOffset',
    }, 'en-GB')
      .formatToParts(moment)
      .map((part) => [part.type, part.value]),
  )
  const offset = parts.timeZoneName === 'GMT' ? '+00:00' : String(parts.timeZoneName).replace('GMT', '')
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`
}

/** Now, as a local ISO timestamp. Use for createdAt / checkInAt / paidAt. */
export function nowIso(): IsoDateTime {
  return toLocalIso(now())
}

/** Local time 'HH:MM' of a timestamp, for grouping by hour. */
export function localHourOf(moment: IsoDateTime): number {
  return Number(hourFormat().format(new Date(moment)))
}
