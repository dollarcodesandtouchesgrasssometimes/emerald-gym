import { formatNumber } from './format'

/**
 * Unit conversions. Everything is STORED in metric (kg, cm, ml); screens convert for
 * display and convert typed values back before saving.
 */
export type WeightUnit = 'kg' | 'lb'
export type LengthUnit = 'cm' | 'in'

const KG_PER_LB = 0.45359237
const CM_PER_IN = 2.54

export function toDisplayWeight(kilograms: number, unit: WeightUnit): number {
  return unit === 'kg' ? kilograms : kilograms / KG_PER_LB
}

export function fromDisplayWeight(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value * KG_PER_LB
}

export function toDisplayLength(centimetres: number, unit: LengthUnit): number {
  return unit === 'cm' ? centimetres : centimetres / CM_PER_IN
}

export function fromDisplayLength(value: number, unit: LengthUnit): number {
  return unit === 'cm' ? value : value * CM_PER_IN
}

/** Rounds to one decimal place, the precision used for body and lifting numbers. */
export function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function formatWeight(kilograms: number, unit: WeightUnit, digits = 1): string {
  return `${formatNumber(toDisplayWeight(kilograms, unit), { maximumFractionDigits: digits })} ${unit}`
}

export function formatLength(centimetres: number, unit: LengthUnit, digits = 1): string {
  return `${formatNumber(toDisplayLength(centimetres, unit), { maximumFractionDigits: digits })} ${unit}`
}

/** Litres with up to two decimals, e.g. "2.25 L". */
export function formatLitres(millilitres: number): string {
  return `${formatNumber(millilitres / 1000, { maximumFractionDigits: 2 })} L`
}
