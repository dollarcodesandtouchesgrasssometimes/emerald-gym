import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'
import { brand } from './src/config/brand.ts'

// `npm run pwa:icons` writes the PWA icons, Apple touch icon and favicon.ico next to the source.
// For a new client: replace public/favicon.svg, set brand.iconBackground, run the script, commit.
const onBrand = { background: brand.iconBackground }

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: onBrand },
    apple: { ...minimal2023Preset.apple, resizeOptions: onBrand },
  },
  images: ['public/favicon.svg'],
})
