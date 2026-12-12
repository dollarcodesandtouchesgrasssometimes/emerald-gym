import { describe, expect, it } from 'vitest'
import { formatDate } from './format'

describe('formatDate', () => {
  it('returns an empty string for a missing optional date instead of throwing', () => {
    expect(formatDate('')).toBe('')
  })

  it('formats a calendar date', () => {
    expect(formatDate('2026-12-10')).toMatch(/2026/)
  })
})
