import { defaultBusinessSettings, type BusinessSettings } from '@/config/business'
import { brand } from '@/config/brand'
import { createStore } from './create-store'

/**
 * Live business settings: defaults from `config/business.ts` plus the owner's edits
 * from the Settings screen, saved in this browser. With a backend this becomes a
 * `business_settings` table, and only this file changes.
 */

const SETTINGS_KEY = `${brand.id}:settings:v1`

/** Merge stored settings over defaults section by section, so new settings get defaults. */
function revive(stored: unknown): BusinessSettings | null {
  if (!stored || typeof stored !== 'object') return null
  const partial = stored as Partial<BusinessSettings>
  const defaults = defaultBusinessSettings
  return {
    profile: { ...defaults.profile, ...partial.profile, address: { ...defaults.profile.address, ...partial.profile?.address } },
    openingHours: partial.openingHours?.length === 7 ? partial.openingHours : defaults.openingHours,
    branding: { ...defaults.branding, ...partial.branding },
    regional: { ...defaults.regional, ...partial.regional },
    payments: { ...defaults.payments, ...partial.payments, enabledMethods: { ...defaults.payments.enabledMethods, ...partial.payments?.enabledMethods } },
    checkIn: { ...defaults.checkIn, ...partial.checkIn },
    notifications: { enabledChannels: { ...defaults.notifications.enabledChannels, ...partial.notifications?.enabledChannels } },
    features: { ...defaults.features, ...partial.features },
  }
}

export const settingsStore = createStore<BusinessSettings>(() => structuredClone(defaultBusinessSettings), {
  storageKey: SETTINGS_KEY,
  revive,
})

/** Current settings, for plain functions (formatting, services). */
export const getSettings = settingsStore.get

/** Current settings, for components. Re-renders when settings change. */
export const useSettings = settingsStore.useStore

export function updateSettings(change: (current: BusinessSettings) => BusinessSettings): void {
  settingsStore.update(change)
}

export function resetSettings(): void {
  settingsStore.set(structuredClone(defaultBusinessSettings))
}
