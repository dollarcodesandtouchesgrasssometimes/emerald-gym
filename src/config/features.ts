/**
 * Optional modules a client can switch on or off (Settings → Modules). Turning one off
 * removes it from navigation and shows a "module disabled" page on its URL.
 *
 * Core modules (dashboard, members, plans, payments, attendance, profile, ...) have no
 * flag: every client gets them. Live values come from `store/settings.ts`.
 */
export const defaultFeatureFlags = {
  analytics: true,
  expenses: true,
  trainers: true,
  fitnessPlans: true,
  announcements: true,
  automations: true,
  digitalCard: true,
  workouts: true,
  nutrition: true,
  waterTracker: true,
  bodyProgress: true,
  aiAssistant: true,
}

export type FeatureFlag = keyof typeof defaultFeatureFlags
export type FeatureFlags = Record<FeatureFlag, boolean>

export const featureFlagLabels: Record<FeatureFlag, { label: string; portal: 'owner' | 'member' }> = {
  analytics: { label: 'Analytics', portal: 'owner' },
  expenses: { label: 'Expenses', portal: 'owner' },
  trainers: { label: 'Trainers', portal: 'owner' },
  fitnessPlans: { label: 'Fitness plan templates', portal: 'owner' },
  announcements: { label: 'Announcements', portal: 'owner' },
  automations: { label: 'Automations', portal: 'owner' },
  digitalCard: { label: 'Digital membership card', portal: 'member' },
  workouts: { label: 'Workouts and exercise library', portal: 'member' },
  nutrition: { label: 'Nutrition and calorie tracking', portal: 'member' },
  waterTracker: { label: 'Water tracker', portal: 'member' },
  bodyProgress: { label: 'Body progress', portal: 'member' },
  aiAssistant: { label: 'AI fitness assistant', portal: 'member' },
}

export function isFeatureEnabled(flags: FeatureFlags, flag: FeatureFlag | undefined): boolean {
  return flag === undefined || flags[flag]
}
