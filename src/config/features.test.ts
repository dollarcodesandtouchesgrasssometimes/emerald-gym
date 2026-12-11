import { describe, expect, it } from 'vitest'
import { defaultFeatureFlags, isFeatureEnabled } from './features'

describe('feature flags', () => {
  it('treats modules without a flag as always on', () => {
    expect(isFeatureEnabled({ ...defaultFeatureFlags }, undefined)).toBe(true)
  })

  it('reads the flag value, so the assistant can be switched off on its own', () => {
    const flags = { ...defaultFeatureFlags, aiAssistant: false }
    expect(isFeatureEnabled(flags, 'aiAssistant')).toBe(false)
    expect(isFeatureEnabled(flags, 'nutrition')).toBe(defaultFeatureFlags.nutrition)
  })
})
