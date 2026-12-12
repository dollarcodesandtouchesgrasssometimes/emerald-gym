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
  calorieTargets: true,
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
  calorieTargets: { label: 'Standalone calorie and macro tracker', portal: 'member' },
}

/**
 * Modules kept in the code base for other Emerald App Engine products but not part of the
 * FORMA product: always off, hidden from Settings → Modules, and their URLs show the
 * "turned off" page. Their data and backend tables are untouched. Remove a flag from this
 * list to bring the module back for a client who buys it.
 */
export const RETIRED_FLAGS: readonly FeatureFlag[] = ['expenses', 'trainers', 'automations', 'aiAssistant', 'calorieTargets']

/** Flags a client can actually switch in Settings → Modules. */
export const switchableFlags = (Object.keys(featureFlagLabels) as FeatureFlag[]).filter((flag) => !RETIRED_FLAGS.includes(flag))

export function isFeatureEnabled(flags: FeatureFlags, flag: FeatureFlag | undefined): boolean {
  return flag === undefined || (flags[flag] && !RETIRED_FLAGS.includes(flag))
}
