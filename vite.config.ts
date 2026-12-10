import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { brand, THEME_STORAGE_KEY } from './src/config/brand.ts'

/** Escapes text so a brand value like `Smith & "Sons"` cannot break the HTML. */
function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Fills the __BRAND_*__ placeholders in index.html from src/config/brand.ts,
 * so the app name and theme storage key are written in one place only.
 */
function brandHtml(): Plugin {
  // The storage key and colours are injected into a <script>, so they must be
  // simple tokens. Fail the build loudly instead of emitting broken JavaScript.
  if (!/^[a-z0-9:-]+$/.test(THEME_STORAGE_KEY)) {
    throw new Error(`brand.id must be lowercase letters, numbers and dashes. Got "${brand.id}".`)
  }

  const replacements: Record<string, string> = {
    __BRAND_NAME__: escapeHtml(brand.name),
    __BRAND_DESCRIPTION__: escapeHtml(brand.description),
    __BRAND_THEME_COLOR_LIGHT__: brand.themeColor.light,
    __BRAND_THEME_COLOR_DARK__: brand.themeColor.dark,
    __THEME_STORAGE_KEY__: THEME_STORAGE_KEY,
  }

  return {
    name: 'emerald:brand-html',
    transformIndexHtml(html) {
      return Object.entries(replacements).reduce(
        (result, [placeholder, value]) => result.replaceAll(placeholder, value),
        html,
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react(), tailwindcss(), brandHtml()],
  resolve: {
    alias: {
      // `@/features/theme` instead of `../../features/theme`
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
