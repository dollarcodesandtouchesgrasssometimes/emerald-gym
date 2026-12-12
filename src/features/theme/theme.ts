import { brand, THEME_STORAGE_KEY } from '@/config/brand'
import { readStorage, writeStorage } from '@/services/storage'

/** What the user picked. "system" follows the operating system setting. */
export type ThemePreference = 'light' | 'dark' | 'system'

/** What is actually on screen. */
export type ResolvedTheme = 'light' | 'dark'

export const THEME_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system']

const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)'

function isThemePreference(value: unknown): value is ThemePreference {
  return THEME_PREFERENCES.includes(value as ThemePreference)
}

/** Reads the saved preference, ignoring anything missing or invalid. */
export function readStoredPreference(): ThemePreference {
  const stored = readStorage(THEME_STORAGE_KEY)
  // Dark is the product default; light and system remain one tap away.
  return isThemePreference(stored) ? stored : 'dark'
}

export function storePreference(preference: ThemePreference): void {
  writeStorage(THEME_STORAGE_KEY, preference)
}

export function getSystemTheme(): ResolvedTheme {
  return window.matchMedia(DARK_MEDIA_QUERY).matches ? 'dark' : 'light'
}

/** Calls `onChange` whenever the OS theme changes. Returns an unsubscribe function. */
export function subscribeToSystemTheme(onChange: (theme: ResolvedTheme) => void): () => void {
  const mediaQuery = window.matchMedia(DARK_MEDIA_QUERY)
  const handleChange = (event: MediaQueryListEvent) => onChange(event.matches ? 'dark' : 'light')
  mediaQuery.addEventListener('change', handleChange)
  return () => mediaQuery.removeEventListener('change', handleChange)
}

export function resolveTheme(preference: ThemePreference, systemTheme: ResolvedTheme): ResolvedTheme {
  return preference === 'system' ? systemTheme : preference
}

/** Puts the theme on the page: the `dark` class on <html> and the browser UI colour. */
export function applyTheme(theme: ResolvedTheme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', brand.themeColor[theme])
}
