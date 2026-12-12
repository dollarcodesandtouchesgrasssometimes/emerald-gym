/**
 * Brand configuration: the single place for brand identity values.
 *
 * To white-label this app for another client, change the values here and the
 * colour tokens in `src/styles/theme.css`. Nothing else should hardcode the
 * app name, tagline or theme storage key.
 *
 * This file is also imported by `vite.config.ts` (to fill in `index.html`),
 * so it must stay plain data: no React, no browser APIs, no other imports.
 */
export const brand = {
  /** Stable machine id. Used to namespace browser storage keys. */
  id: 'forma',
  /** Full product name shown in the header, page title and home screen. */
  name: 'FORMA',
  /** Short name for tight spaces (mobile header, future app icon label). */
  shortName: 'FORMA',
  /** One-line description shown under the name. */
  tagline: 'Built for better.',
  /** Used for the HTML meta description. */
  description: 'FORMA: premium gym management and member fitness app. Built for better.',
  /** Who builds and maintains the product. */
  publisher: 'Emerald Media',
  /**
   * Browser UI colour (mobile address bar), per theme.
   * Keep these in step with `--background` in `src/styles/theme.css`.
   */
  themeColor: {
    light: '#f5f7f4',
    dark: '#090d0c',
  },
  /**
   * Background behind the app icon on home screens (maskable and Apple icons).
   * Keep in step with the fill in `public/favicon.svg`, the icon source; run
   * `npm run pwa:icons` after changing either.
   */
  iconBackground: '#090d0c',
} as const

/** localStorage key that stores the user's theme preference. */
export const THEME_STORAGE_KEY = `${brand.id}:theme`
