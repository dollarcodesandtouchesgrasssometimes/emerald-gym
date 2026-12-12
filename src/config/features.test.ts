import { describe, expect, it } from 'vitest'
import { defaultFeatureFlags, isFeatureEnabled, RETIRED_FLAGS, switchableFlags } from './features'

describe('feature flags', () => {
  it('keeps retired modules off even when their flag is on', () => {
    for (const flag of RETIRED_FLAGS) expect(isFeatureEnabled({ ...defaultFeatureFlags, [flag]: true }, flag)).toBe(false)
  })
  it('lets switchable modules follow their flag, and core modules always show', () => {
    expect(isFeatureEnabled({ ...defaultFeatureFlags, workouts: false }, 'workouts')).toBe(false)
    expect(isFeatureEnabled(defaultFeatureFlags, 'workouts')).toBe(true)
    expect(isFeatureEnabled(defaultFeatureFlags, undefined)).toBe(true)
  })
  it('never offers a retired module in Settings', () => {
    expect(switchableFlags.some((flag) => RETIRED_FLAGS.includes(flag))).toBe(false)
  })
})
