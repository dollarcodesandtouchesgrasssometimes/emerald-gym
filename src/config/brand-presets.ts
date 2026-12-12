import type { AccentPreset } from './business'

interface PresetColours {
  /** Buttons, links, active navigation, chart line. */
  primary: string
  /** Text and icons on top of `primary`. */
  onPrimary: string
  /** Secondary performance accent (streaks, records, the active tab). */
  highlight: string
}

export interface BrandPreset {
  label: string
  description: string
  dark: PresetColours
  light: PresetColours
}

/**
 * The three controlled brand presets a client can pick in Settings → Branding.
 * Only these combinations exist, so every pick keeps WCAG AA contrast (checked in
 * brand-presets.test.ts) and nothing a client chooses can break the layout.
 */
export const brandPresets: Record<AccentPreset, BrandPreset> = {
  emerald: {
    label: 'Emerald',
    description: 'Mint on near-black. The FORMA default.',
    dark: { primary: '#a5f3d0', onPrimary: '#062a1e', highlight: '#c9f76a' },
    light: { primary: '#176b4d', onPrimary: '#ffffff', highlight: '#176b4d' },
  },
  signature: {
    label: 'Signature',
    description: 'Champagne gold for boutique studios.',
    dark: { primary: '#e9d3a2', onPrimary: '#2a1f08', highlight: '#f3e5c2' },
    light: { primary: '#765716', onPrimary: '#ffffff', highlight: '#765716' },
  },
  performance: {
    label: 'Performance',
    description: 'Electric lime for training-first gyms.',
    dark: { primary: '#c9f76a', onPrimary: '#16210a', highlight: '#a5f3d0' },
    light: { primary: '#3d5f10', onPrimary: '#ffffff', highlight: '#3d5f10' },
  },
}

export const PRESET_BACKGROUNDS = { dark: '#090d0c', light: '#f5f7f4' } as const

/** Unknown stored values (e.g. an older 'ocean') fall back to Emerald. */
export function presetFor(value: string | undefined): BrandPreset {
  return brandPresets[value as AccentPreset] ?? brandPresets.emerald
}

/** CSS variables RootLayout puts on <html>; theme.css reads them for both themes. */
export function presetVariables(preset: BrandPreset): Record<string, string> {
  return {
    '--brand-primary': preset.light.primary,
    '--brand-on-primary': preset.light.onPrimary,
    '--brand-highlight': preset.light.highlight,
    '--brand-primary-dark': preset.dark.primary,
    '--brand-on-primary-dark': preset.dark.onPrimary,
    '--brand-highlight-dark': preset.dark.highlight,
  }
}

/** WCAG 2 contrast ratio between two #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}
