# Development log

Technical decisions and changes, newest first. Each entry says what changed and why.

---

## 2026-12-10 — Day 1: development foundation

### Starting point

- Vite 8.4 + React 19.3 + TypeScript 7.0 + oxlint 1.97 template, one commit on `master`.
- `App.tsx` held a demo in-memory "Total Members" counter.
- Lint and build both passed before any change.

### Decisions

**1. Tailwind CSS v4 through `@tailwindcss/vite`**
- *What:* utility-first CSS. Classes like `flex p-4 bg-primary` style elements directly.
- *Why:* fast to build consistent, responsive UI; it is also what shadcn/ui is built on.
- *How:* v4 needs no `tailwind.config.js` or PostCSS config. The Vite plugin is added in
  `vite.config.ts` and `src/index.css` starts with `@import 'tailwindcss'`.
  `@tailwindcss/vite` 4.3.5 declares support for Vite 8.
- *Files:* `package.json`, `vite.config.ts`, `src/index.css`.

**2. Lucide React for icons** — tree-shaken, so only icons we import are bundled.

**3. Design tokens in CSS, identity in TypeScript**
- *What:* `src/styles/theme.css` defines colours as CSS variables (light in `:root`, dark
  in `.dark`) and maps them to Tailwind utilities with `@theme inline`.
  `src/config/brand.ts` holds the name, tagline, publisher and storage key.
- *Why colours live in CSS:* they must apply before JavaScript runs (otherwise the page
  would flash unstyled), and Tailwind generates utilities from CSS variables.
- *Why semantic names:* components use `bg-primary`, never `bg-emerald-600`, so a new
  client brand is a values-only change. Names follow the shadcn/ui convention.
- Colours use `oklch()`, which keeps perceived brightness consistent across hues.

**4. Brand values injected into `index.html` at build time**
- A ~30-line Vite plugin (`brandHtml` in `vite.config.ts`) replaces `__BRAND_NAME__` and
  similar placeholders with values from `brand.ts`. Values are HTML-escaped, and the
  build fails if `brand.id` contains characters unsafe for the inline script.
- *Why:* the page title, meta description and theme storage key are needed before React
  loads. This keeps them written in one place only.
- *Consequence:* `brand.ts` is compiled by both TypeScript projects
  (`tsconfig.node.json` now includes it), so it must stay plain data.

**5. Theme system (light / dark / system, persisted)**
- `features/theme/theme.ts`: pure helpers (read/save preference, resolve, apply).
- `ThemeProvider.tsx`: holds the state, follows OS changes (`matchMedia` listener) and
  other tabs (`storage` event), saves choices, applies the `dark` class.
- `index.html` inline script: applies the saved theme before first paint (no flash).
- `index.css`: `@custom-variant dark` makes Tailwind's `dark:` follow the class.
- Invalid or missing stored values fall back to `system`. Storage errors (private mode)
  are swallowed by `services/storage.ts`, so the app never crashes over a preference.
- Context and hook are in separate files from the component to keep React fast refresh
  and the `react/only-export-components` lint rule happy.

**6. App shell without a router**
- Sidebar (md+), header, bottom tab bar (< md). One `mainNavigation` list in
  `config/navigation.ts` feeds both menus.
- Unbuilt modules show disabled with "Soon". Nav items are `<button>`s for now because
  there are no routes yet; they become links when routing is added.
- *Why no router yet:* there is only one page. Adding React Router now would be an
  unused dependency.

**7. `@/` import alias** — `tsconfig.app.json` `paths` + `resolve.alias` in
`vite.config.ts`. Matches shadcn/ui's default.

**8. shadcn/ui deferred** — no screen needs its components yet. Tokens and alias are
already compatible, so it can be added with its CLI when the first form or dialog is built.

### Removed

- `src/App.css`, `src/assets/hero.png`, `react.svg`, `vite.svg`, `public/icons.svg`:
  unused template leftovers (nothing imported them).
- The demo "Total Members" counter in `App.tsx`: it only held a number in memory and
  reset on reload. Membership management is out of scope for this phase and will be
  built properly as a feature module.
- Vite favicon replaced with a simple emerald dumbbell mark.

### Security housekeeping

- `.gitignore` now excludes `.env` and `.env.*` (except `.env.example`), so secrets in
  environment files can never be committed by accident. Previously only `*.local` was ignored.

### Verification

- `npm run lint`: exit 0, no findings.
- `npx tsc -b`: exit 0.
- `npm run build`: success. JS 234.87 kB (74.02 kB gzip), CSS 15.94 kB (4.08 kB gzip).
- Browser (dev server): light/dark/system switching, persistence across reload, invalid
  stored value falls back to system, live OS change followed, phone / tablet / desktop
  layouts, no console errors.

### Known limitations / technical debt

- The inline theme script in `index.html` duplicates `resolveTheme()` logic in plain
  JavaScript (it must run before the bundle). Keep both in step.
- A future Content Security Policy will need a hash for that inline script.
- `brand.themeColor` duplicates the `--background` values in `theme.css`.
- Navigation buttons do nothing yet; routing is a future task.
- The Vite DevTools floating button (dev server only, from the original template config)
  overlaps the bottom-left corner on small screens. It does not appear in production builds.
- No automated tests yet. A test runner (Vitest) should be added when real logic arrives.
