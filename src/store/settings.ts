import { defaultBusinessSettings, type BusinessSettings } from '@/config/business'
import { brand } from '@/config/brand'
import { usesSupabase } from '@/config/data-source'
import { createStore } from './create-store'

/**
 * Live business settings: defaults from `config/business.ts` plus the owner's edits.
 * Demo: saved in this browser. Real backend: loaded from and saved to the gym_settings
 * table through `services/settings.ts`.
 */

const SETTINGS_KEY = `${brand.id}:settings:v1`

/** Merge stored settings over defaults section by section, so new settings get defaults. */
export function reviveSettings(stored: unknown): BusinessSettings | null {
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
    whatsapp: { ...defaults.whatsapp, ...partial.whatsapp },
    features: { ...defaults.features, ...partial.features },
  }
}

// With the real backend, settings come from the database (services/settings.ts), not this browser.
export const settingsStore = createStore<BusinessSettings>(
  () => structuredClone(defaultBusinessSettings),
  usesSupabase ? {} : { storageKey: SETTINGS_KEY, revive: reviveSettings },
)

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
