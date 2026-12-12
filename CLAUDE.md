# CLAUDE.md — Emerald Gym

Permanent instructions for anyone (human or AI) working on this codebase.

## What this is

Emerald Gym is the first app of **Project Emerald Apps** by Emerald Media: reusable,
modular, white-label business applications. It has two portals in one app: **owner**
(`/owner`, desktop-first SaaS) and **member** (`/member`, mobile-first fitness app).
Product scope: `docs/PRODUCT_REQUIREMENTS.md`. The current product brand is **FORMA**
("Built for better."), a dark-first premium design: `docs/REDESIGN_REPORT.md`. The repository
and package keep the name emerald-gym. Treat every piece of code as something a
future client app will reuse. Prefer clear, maintainable code over clever code.

The owner is learning application development. When making a significant technical
decision, briefly explain what it is, why it is needed, which files change, and how it
helps the reusable foundation.

## Stack

- React 19, TypeScript 7 (native compiler), Vite 8
- Tailwind CSS v4 via `@tailwindcss/vite` (no `tailwind.config.js`; config lives in CSS)
- React Router 8 (data router: `createBrowserRouter`, routes in `src/router.tsx`)
- Lucide React for icons; uqr (tiny, no dependencies) draws real QR codes as SVG
- Installable app (PWA): vite-plugin-pwa; see `docs/PWA.md`. The service worker precaches only
  the app's own files and must never cache Supabase responses (no runtime caching).
- oxlint for linting; Vitest (dev only) for unit and workflow tests
- Supabase (`@supabase/supabase-js`): schema, RLS and seed in `supabase/`; client in
  `src/lib/supabase.ts` (loaded lazily, so the demo build does not download it).
  `VITE_DATA_SOURCE=supabase` switches the services to the database; the default is the demo.
- Planned, not yet added: shadcn/ui and a chart library (when a screen needs them),
  Cloudflare Pages deployment, Capacitor mobile packaging

## Commands

```bash
npm install        # install dependencies
npm run dev        # dev server at http://localhost:5173
npm run lint       # oxlint
npm test           # Vitest: domain rules + cross-portal service workflows
npx tsc -b         # type check only
npm run build      # type check + production build into dist/
npm run preview    # serve the production build locally
npm run db:seed:generate  # rebuild supabase/seed.sql from src/mocks (fictional dev data)
```

Before finishing any change, run `npm run lint`, `npm test` and `npm run build` and report
the real results, including failures. Tests sit next to the code (`*.test.ts`); add one when
you change a business rule in `domain/` or a multi-step service.

## Folder structure (src/)

| Folder        | Holds                                                                 |
| ------------- | --------------------------------------------------------------------- |
| `config/`     | brand, business (locale/currency/timezone/payments), feature flags, module registry. |
| `styles/`     | Design tokens (`theme.css`).                                          |
| `components/` | Reusable, feature-agnostic UI. The UI kit is `components/ui` (import from its index). |
| `features/`   | Self-contained feature modules. Each exposes a public `index.ts`.     |
| `layouts/`    | Portal frames: `owner/`, `member/`, `shared/`, plus `RootLayout`.     |
| `pages/`      | Screens, grouped by portal. A page composes layouts, components and features. |
| `services/`   | The only data access layer: the demo database, or Supabase via `services/remote/`. Async functions. |
| `mocks/`      | Typed sample data. Imported **only** by `services/`.                  |
| `domain/`     | Pure business rules (no React, no data access), e.g. membership status. |
| `hooks/`      | Shared React hooks (`useAsync`, `useAction`).                          |
| `store/`      | Small client stores (`createStore`); `settings.ts` holds business settings and feature flags. |
| `lib/`        | Framework-free helpers: formatting, dates, clock, `cn`.               |
| `types/`      | Domain and shared types. Feature-only types stay in the feature.      |

Do not create empty folders or placeholder files "for later". Add a folder when the first
real file needs it.

## Rules

- **Branding is centralized.** App name, tagline and storage keys come from
  `src/config/brand.ts`. Colours, radius and fonts come from `src/styles/theme.css`.
  Never hardcode the brand name or raw colours (`#10b981`, `bg-emerald-600`) in
  components; use semantic utilities (`bg-primary`, `text-muted-foreground`, `border-border`).
- `brand.ts` is also imported by `vite.config.ts`, so it must stay plain data with no
  imports, React or browser APIs.
- Import with the `@/` alias (`@/features/theme`), not long `../../` chains.
- Import a feature through its `index.ts`, never its inner files.
- Keep React context objects and hooks in their own files (not in component files) so
  fast refresh keeps working and the `react/only-export-components` lint rule passes.
- Every UI change must work on phone (< 768px), tablet (768–1023px) and desktop
  (>= 1024px), in both light and dark themes.
- Accessibility: real `<button>`/`<a>` elements, `aria-label` on icon-only buttons,
  `aria-current="page"` on the active nav item, visible focus states.
- Security: no secrets in code or in `VITE_*` variables (they are shipped to the
  browser). Use `.env.local` (git-ignored) for local config. Never store tokens or
  personal data in localStorage. Avoid `dangerouslySetInnerHTML`.
- Add a dependency only when it is genuinely needed, and say why in the development log.
- **Modules come from the registry.** Add or rename a module in `config/modules.ts`;
  routes and navigation follow. Optional modules need a flag in `config/features.ts`.
- **Data goes through services.** Pages and components never import `mocks/`. Load data
  with `useAsync(() => service(...))` and render it with `<AsyncView>` so loading, error
  and empty states are always handled.
- **Changes go through `useAction`.** Services throw `ServiceError` with field errors; the
  success toast appears only after the service confirms. Every change calls `mutate()` in
  `services/mock-db.ts` so screens using `useAsync` refresh. The mock database is kept in
  memory only (no personal data in localStorage). One documented exception: fitness tables
  for the fictional demo members (`DEMO_MEMBER_IDS`) are saved under `<brand>:demo-fitness:v2`
  so daily logging survives a reload. Progress photos are never saved or sent anywhere in the demo.
- **Real backend mode** (`config/data-source.ts`). After sign-in, `services/remote/sync.ts`
  loads every table the user may see into the same in-memory shape, so services keep their
  code. `perform()` then saves by diffing that shape (`remote/tables.ts` maps rows) and
  pushing inserts/updates/deletes; money, renewals, check-in and contact changes call RPCs
  through `callRemote`. A refused or failed save rolls back, reloads and shows an error:
  never fall back to demo data. Add a new table to `TABLES` in `remote/tables.ts`. The
  Supabase session is kept in sessionStorage (per tab, gone when the tab closes); nothing
  else is stored in the browser. Proofs and photos go to private Storage buckets and are
  shown through 10-minute signed URLs.
- **Simulations are labelled.** Gateway payments, WhatsApp/push delivery, the AI assistant and
  (in demo mode) QR check-in and automations are simulated; the UI must say so and never claim
  something was sent or settled. In real mode QR check-in uses one-time server codes and
  automations write real in-app messages. Paid services go through `services/integrations.ts`
  (all `not_configured`) and must run server-side. WhatsApp click-to-chat only opens wa.me links.
  Approving a manual payment requires the owner to confirm the money actually arrived.
- **Money** is `Money { amountMinor, currency }` (integer minor units). Never use floats
  for money and never hardcode a currency symbol or currency icon; format with
  `formatMoney`. Numbers and dates go through `lib/format.ts`.
- **Dates:** calendar dates are `IsoDate` strings ('YYYY-MM-DD') handled with `lib/dates.ts`;
  timestamps are `IsoDateTime`. Get "today"/"now" from `lib/clock.ts`, never `new Date()`
  in screens.
- Use the UI kit (`@/components/ui`) before writing new primitives; dialogs and drawers
  use the native `<dialog>` via `Dialog`/`Drawer`.
- Status must never rely on colour alone: use `StatusBadge` (colour + text).
- Respect reduced motion: animate only with `motion-safe:` or plain transitions (the
  global rule in `index.css` disables them when requested).
- Owner screens are desktop-first; member screens are mobile-first. Test both portals.
- Real access control must be enforced by the backend (row-level security, server
  functions). Frontend routing, feature flags and member-scoped services are not security.
  The Day 3 plan is in `docs/BACKEND_REQUIREMENTS.md`.
- The demo portal switcher (`features/demo-portal`) is **not authentication** and only
  renders in development demo mode. Member screens get the member id from
  `useCurrentMemberId()` (the signed-in profile in real mode). Portals are guarded by
  `features/auth` (`RequirePortal`), which is convenience only: RLS is the real check.

## Scope boundaries (until the owner says otherwise)

Not yet: online payment processing, AI API calls, WhatsApp or push delivery, staff and trainer screens. In real backend
mode these are switched off or labelled as simulated.

Retired from FORMA (code and data kept for other Emerald apps): expenses, trainers, automations,
AI assistant, standalone calorie tracker and the rest timer. They are forced off by
`RETIRED_FLAGS` in `config/features.ts`; do not surface them again without the owner's say-so.
Revenue is money received, never shown as profit. Design rules: use the tokens in
`styles/theme.css` (`bg-elevated`, `text-highlight`, `brand-gradient`, `glass`, `grain`), the
display font for headings and numbers (`font-display`, `stat-number`), Anton (`font-athletic`)
only for photo heroes, and licensed local photos listed in `docs/ASSET_LICENSES.md`.
Complete feature interfaces are built module by module in later phases.

## Process

- Never commit or push without the owner's explicit approval.
- Do not modify unrelated files or remove existing functionality without explaining why.
- Record notable technical decisions and changes in `docs/DEVELOPMENT_LOG.md`.
- Do not claim something works unless it has been tested.

## Database (supabase/)

- Schema changes are new files in `supabase/migrations/`, never edits to applied ones.
  Follow the rules in `supabase/README.md` (RLS on every table, gym-scoped composite keys,
  role-checking SECURITY DEFINER functions with `search_path = ''`).
- Members' fitness data and progress photos are private to the member: no owner or staff
  policy. Trainers read them only when the member opted in.
- Only the publishable key goes in `.env.local`. `src/lib/supabase.ts` refuses secret keys.
- Never run migrations, seeds or resets against a remote project without the owner's approval.
