import type { IsoDate } from '@/types/common'

/**
 * The calendar date all mock data is written around. Keep in step with FIXED_NOW in
 * `lib/clock.ts`, which freezes the app's clock at 6 pm on this date.
 */
export const MOCK_TODAY: IsoDate = '2026-12-10'

/** Mock data is for a gym in India, so timestamps carry the IST offset. */
export const MOCK_TZ_OFFSET = '+05:30'

/** Check-ins on the mock "today" stop at the frozen clock time (6 pm). */
export const MOCK_NOW_HOUR = 18

/**
 * Fictional sample members whose fitness logs are kept between reloads (see
 * services/mock-db.ts). Never add a real person's id here.
 */
export const DEMO_MEMBER_IDS: readonly string[] = ['m01', 'm03', 'm05', 'm06']
