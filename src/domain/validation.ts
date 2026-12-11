/**
 * Small, dependency-free validators shared by forms and services. Services validate
 * again even when a form already did: a backend must never trust the browser.
 */

export function isBlank(value: string | null | undefined): boolean {
  return !value || value.trim() === ''
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

/** Loose international phone check: optional +, then 8-15 digits (spaces and dashes allowed). */
export function isPhone(value: string): boolean {
  const digits = value.replace(/[\s()-]/g, '')
  return /^\+?\d{8,15}$/.test(digits)
}

/** Digits only, for comparing phone numbers that are formatted differently. */
export function normalizePhone(value: string): string {
  return value.replace(/\D/g, '').slice(-10)
}

export function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
}

/** 'HH:MM' 24-hour. */
export function isTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

/** Collects field errors; `ok` is true when there are none. */
export function createErrors() {
  const errors: Record<string, string> = {}
  return {
    errors,
    add(field: string, message: string) {
      if (!errors[field]) errors[field] = message
    },
    get ok() {
      return Object.keys(errors).length === 0
    },
  }
}
