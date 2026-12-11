import { usesSupabase } from '@/config/data-source'
import type { BusinessSettings } from '@/config/business'
import { getSettings, reviveSettings, settingsStore } from '@/store/settings'
import { fetchGymSettings, saveGymSettings } from './remote/sync'

/**
 * Business settings and feature flags. Screens save through `saveSettings`; the success
 * message should only be shown after it resolves.
 */
export async function saveSettings(change: (current: BusinessSettings) => BusinessSettings): Promise<void> {
  const next = change(getSettings())
  if (usesSupabase) {
    const { features, ...settings } = next
    await saveGymSettings(
      {
        name: next.profile.displayName,
        legal_name: next.profile.legalName,
        locale: next.regional.locale,
        currency: next.regional.currency,
        time_zone: next.regional.timeZone,
        week_starts_on: next.regional.weekStartsOn,
      },
      settings,
      features,
    )
  }
  settingsStore.set(next)
}

/** Real backend: loads the signed-in user's gym settings. The gyms row wins for regional values. */
export async function loadSettings(): Promise<void> {
  const { gym, settings } = await fetchGymSettings()
  const stored = { ...((settings?.settings as object) ?? {}), features: settings?.feature_flags ?? {} } as Partial<BusinessSettings>
  const merged = reviveSettings(stored) ?? getSettings()
  settingsStore.set({
    ...merged,
    profile: { ...merged.profile, displayName: String(gym.name), legalName: String(gym.legal_name ?? merged.profile.legalName) },
    regional: {
      locale: String(gym.locale),
      currency: String(gym.currency),
      timeZone: String(gym.time_zone),
      weekStartsOn: Number(gym.week_starts_on),
    },
  })
}
