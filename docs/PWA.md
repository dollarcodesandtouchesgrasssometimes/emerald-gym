# Installable app (PWA)

Emerald Gym can be installed to a phone home screen or a computer's dock and opens full screen.
It is built with [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) (Workbox `generateSW`).

## What is where

| Piece | File |
| --- | --- |
| Manifest (name, colours, icons, standalone) | `installableApp()` in `vite.config.ts`, values from `src/config/brand.ts` |
| Icons: 64/192/512 px, 512 px maskable, Apple touch 180 px, `favicon.ico` | generated into `public/` from `public/favicon.svg` by `npm run pwa:icons` (`pwa-assets.config.ts`), committed |
| iOS / Android meta tags | `index.html` (title from `brand.shortName`) |
| Service worker registration and update notice | `src/features/pwa/UpdatePrompt.tsx` (mounted in `RootLayout`) |
| Offline notice | `src/features/pwa/ConnectivityBanner.tsx` (mounted in `RootLayout`) |
| Offline save guard | `src/hooks/useAction.ts`: in real mode a save is refused while offline |
| Install guide + native install button | `src/features/pwa/InstallAppCard.tsx`: member Profile, owner Settings → Business |
| Build output check | `npm run check:pwa` (`scripts/check-pwa.mjs`) after `npm run build` |

### White-label a new client
1. Replace `public/favicon.svg` (square artwork, any viewBox).
2. In `src/config/brand.ts` set `name`, `shortName`, `description`, `themeColor`, `iconBackground`.
3. `npm run pwa:icons`, then `npm run build && npm run check:pwa`, and commit the new PNGs.

## Caching rules (security)

- The service worker **precaches only this site's own built files**: HTML shell, JS, CSS, icons
  and the three self-hosted fonts (about 112 files, 1.4 MB). That is what lets the app open
  offline. Photography (`public/images/*.webp`) is not precached; it loads normally when online.
- There is **no runtime caching**. Supabase is a different origin, so every API call, sign-in,
  token refresh, signed URL (payment proofs, progress photos) and fitness record goes straight
  to the network and is never stored by the service worker. `check:pwa` fails the build check if
  the service worker mentions Supabase or any runtime caching strategy.
- Navigations (`/owner/members`, `/reset-password`, email links) are answered with the cached
  `index.html`; the app then talks to Supabase as usual. Session storage is unchanged
  (`sessionStorage`, per tab; an installed app window counts as its own tab).
- `/sw.js` is served with `Cache-Control: no-cache` (generated `_headers`), so updates are seen.
- The CSP needed no change: the service worker and Workbox runtime are same-origin scripts.

## Offline and updates

- **Offline:** a small pill at the top says "You're offline". Screens already loaded keep their
  data in memory. In real mode, a save started while offline is refused with "Nothing was saved"
  before anything is sent, so no partial change or false success. A save that fails mid-way (the
  connection drops) already rolls back and reloads, as before. Nothing is queued for later.
- **Updates:** the app checks for a new version on start and every hour. When one is ready a card
  says "Update available" with **Later** and **Reload**. It never reloads by itself, so an open
  form or a running workout is not interrupted. If the user picks Later, the new version loads
  the next time the app is opened from scratch.

## Install

- Chrome, Edge, Android: the card shows an **Install Emerald** button (the browser's own
  dialog), plus the menu steps.
- iPhone/iPad: Safari → Share → "Add to Home Screen" (no install prompt exists on iOS).
- Desktop: the install icon in the Chrome/Edge address bar; Safari on Mac: File → Add to Dock.
- The platform the device reports is listed first.

## Test results (2026-12-11)

| Check | Result |
| --- | --- |
| `npm run lint` / `npx tsc -b` | pass / pass |
| `npm test` | 12 files, 70 tests passed (2 new: install platform detection) |
| `npm run build` + `npm run check:pwa` | pass: 4 icons, 111 precached files, no runtime caching |
| Headless Microsoft Edge against a live-mode build served with the generated `_headers` (local stand-in for Cloudflare) | service worker installs and controls the page; the cache holds 104 same-origin files and nothing from another origin; manifest parses (standalone); with the server stopped and the network offline, `/owner/members` opens from cache and shows the sign-in screen and the offline notice; the notice clears when back online; after publishing a changed service worker the "Update available" card appears without a reload, and Reload activates the new version; no console errors |
| Built-in browser pane, 375 px | install card renders on the member Profile, Android steps first |
| Live address after deploy | see `docs/DEPLOYMENT.md` and the deploy notes below |

Found and fixed: on Windows checkouts (CRLF line endings) the build hashed the inline theme
script with `\r\n`, but browsers hash it with `\n`, so the CSP blocked it. The hash is now taken
after normalising line endings (Cloudflare builds on Linux were not affected).

Not verified: installing on a real iPhone, Android phone or desktop; the native install prompt
(headless browsers do not show it); the built-in browser pane cannot register service workers,
so the end-to-end checks used headless Edge instead.

Dependencies: `vite-plugin-pwa` (dev; pulls `workbox-window`, about 6 kB in the app bundle) and
`@vite-pwa/assets-generator` (dev, icon script only). `npm audit --omit=dev`: 0 vulnerabilities;
dev-only tooling reports moderate `glob`/`minimatch` advisories via `workbox-build`, which runs
at build time only.
