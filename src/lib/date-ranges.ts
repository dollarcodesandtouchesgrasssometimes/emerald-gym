import { today } from '@/lib/clock'
import { addDays, addMonths, monthKey } from '@/lib/dates'
import type { IsoDate } from '@/types/common'

export interface DateRange {
  from: IsoDate
  to: IsoDate
}

/** Common report ranges, computed from the business "today". */
export function dateRangePresets(): { id: string; label: string; range: DateRange }[] {
  const now = today()
  const monthStart = `${monthKey(now)}-01`
  return [
    { id: 'this-month', label: 'This month', range: { from: monthStart, to: now } },
    { id: 'last-month', label: 'Last month', range: { from: addMonths(monthStart, -1), to: addDays(monthStart, -1) } },
    { id: '3m', label: 'Last 3 months', range: { from: addMonths(monthStart, -2), to: now } },
    { id: '6m', label: 'Last 6 months', range: { from: addMonths(monthStart, -5), to: now } },
    { id: '12m', label: 'Last 12 months', range: { from: addMonths(monthStart, -11), to: now } },
  ]
}
