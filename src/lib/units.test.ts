import { describe, expect, it } from 'vitest'
import { formatMoney, formatNumber } from './format'
import { formatLitres, fromDisplayLength, fromDisplayWeight, round1, toDisplayLength, toDisplayWeight } from './units'

describe('metric and imperial conversions', () => {
  it('converts weight both ways without drift', () => {
    expect(toDisplayWeight(100, 'lb')).toBeCloseTo(220.462, 3)
    expect(fromDisplayWeight(154, 'lb')).toBeCloseTo(69.853, 3)
    expect(fromDisplayWeight(toDisplayWeight(72.5, 'lb'), 'lb')).toBeCloseTo(72.5, 10)
    expect(toDisplayWeight(72.5, 'kg')).toBe(72.5)
  })

  it('converts length both ways', () => {
    expect(toDisplayLength(2.54, 'in')).toBeCloseTo(1)
    expect(fromDisplayLength(32, 'in')).toBeCloseTo(81.28)
    expect(round1(81.28)).toBe(81.3)
  })
})

describe('locale formatting (default en-IN / INR)', () => {
  it('formats money from integer minor units with Indian grouping', () => {
    expect(formatMoney({ amountMinor: 250000, currency: 'INR' })).toBe('₹2,500')
    expect(formatMoney({ amountMinor: 12345678, currency: 'INR' })).toBe('₹1,23,456.78')
  })

  it('formats numbers and litres', () => {
    expect(formatNumber(1234567)).toBe('12,34,567')
    expect(formatLitres(2250)).toBe('2.25 L')
  })
})
