import { describe, expect, it } from 'vitest'
import { lockedViewport } from './installed-zoom'

describe('lockedViewport', () => {
  const base = 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content'

  it('keeps the layout settings and fixes the scale', () => {
    expect(lockedViewport(base)).toBe(`${base}, minimum-scale=1, maximum-scale=1, user-scalable=no`)
  })

  it('replaces earlier scale settings instead of duplicating them', () => {
    expect(lockedViewport(`${base}, maximum-scale=5, user-scalable=yes`)).toBe(`${base}, minimum-scale=1, maximum-scale=1, user-scalable=no`)
  })
})
