import { brand } from '@/config/brand'
import { createStore } from './create-store'

/**
 * Display preferences for the member app, saved on this device. Not personal data:
 * only how numbers are shown. With accounts they can move to the member's profile.
 */
export interface MemberPreferences {
  weightUnit: 'kg' | 'lb'
  lengthUnit: 'cm' | 'in'
  /** Glass size used by the one-tap water button. */
  glassMillilitres: 200 | 250 | 300 | 500
}

const defaults: MemberPreferences = { weightUnit: 'kg', lengthUnit: 'cm', glassMillilitres: 250 }

export const memberPreferencesStore = createStore<MemberPreferences>(() => ({ ...defaults }), {
  storageKey: `${brand.id}:member-preferences:v1`,
  revive: (stored) => (stored && typeof stored === 'object' ? { ...defaults, ...(stored as Partial<MemberPreferences>) } : null),
})

export const useMemberPreferences = memberPreferencesStore.useStore

export function updateMemberPreferences(patch: Partial<MemberPreferences>) {
  memberPreferencesStore.update((current) => ({ ...current, ...patch }))
}

const KG_PER_LB = 0.45359237

/** Weight in the member's unit, from kilograms. */
export function displayWeight(kilograms: number, unit: MemberPreferences['weightUnit']): number {
  return unit === 'kg' ? kilograms : kilograms / KG_PER_LB
}
