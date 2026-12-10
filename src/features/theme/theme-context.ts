import { createContext } from 'react'
import type { ResolvedTheme, ThemePreference } from './theme'

export interface ThemeContextValue {
  /** What the user picked: light, dark or system. */
  preference: ThemePreference
  /** What is on screen right now. */
  resolvedTheme: ResolvedTheme
  setPreference: (preference: ThemePreference) => void
}

/** `null` means a component used the theme outside <ThemeProvider>. */
export const ThemeContext = createContext<ThemeContextValue | null>(null)
