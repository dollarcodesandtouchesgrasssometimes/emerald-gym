import { THEME_STORAGE_KEY } from '@/config/brand'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  applyTheme,
  getSystemTheme,
  readStoredPreference,
  resolveTheme,
  storePreference,
  subscribeToSystemTheme,
  type ResolvedTheme,
  type ThemePreference,
} from './theme'
import { ThemeContext, type ThemeContextValue } from './theme-context'

interface ThemeProviderProps {
  children: ReactNode
}

/**
 * Owns the theme state for the whole app.
 *
 * The inline script in index.html has already applied the saved theme before
 * React starts. This provider takes over from there: it reads the same saved
 * value, keeps it in sync with the OS and other tabs, and saves new choices.
 */
export function ThemeProvider({ children }: ThemeProviderProps) {
  const [preference, setPreferenceState] = useState<ThemePreference>(readStoredPreference)
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme)

  const resolvedTheme = resolveTheme(preference, systemTheme)

  // Follow the operating system when it switches between light and dark.
  useEffect(() => subscribeToSystemTheme(setSystemTheme), [])

  // Follow changes made in another tab of the same app.
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) setPreferenceState(readStoredPreference())
    }
    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  // Put the resolved theme on the page whenever it changes.
  useEffect(() => applyTheme(resolvedTheme), [resolvedTheme])

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next)
    storePreference(next)
  }, [])

  const value = useMemo<ThemeContextValue>(
    () => ({ preference, resolvedTheme, setPreference }),
    [preference, resolvedTheme, setPreference],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
