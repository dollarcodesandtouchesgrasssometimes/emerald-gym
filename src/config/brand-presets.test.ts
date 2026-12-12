import { describe, expect, it } from 'vitest'
import { brandPresets, contrastRatio, PRESET_BACKGROUNDS, presetFor } from './brand-presets'

describe('brand presets', () => {
  for (const [name, preset] of Object.entries(brandPresets)) {
    for (const mode of ['dark', 'light'] as const) {
      it(`${name} (${mode}) keeps AA contrast`, () => {
        const colours = preset[mode]
        expect(contrastRatio(colours.onPrimary, colours.primary)).toBeGreaterThanOrEqual(4.5)
        expect(contrastRatio(colours.primary, PRESET_BACKGROUNDS[mode])).toBeGreaterThanOrEqual(4.5)
      })
    }
  }
  it('falls back to Emerald for unknown or old values', () => {
    expect(presetFor('ocean')).toBe(brandPresets.emerald)
    expect(presetFor(undefined)).toBe(brandPresets.emerald)
  })
  it('computes known ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0)
  })
})
