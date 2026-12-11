# Emerald Gym

A premium, white-label gym management and personal fitness application, and the first
app of **Project Emerald Apps** by Emerald Media. One app, two portals:

- **Owner portal** (`/owner`) — members, plans, payments, attendance, finance, staff.
- **Member portal** (`/member`) — membership, workouts, nutrition and progress.

> Status: **Phase 2 foundation.** Routing, both portals, configuration, mock data, the UI
> kit, an owner dashboard and a member home are in place. Other modules show placeholder
> pages. There is no real sign-in, database or payment processing yet.
> See [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md).

## Tech stack

| Tool                    | What it does                                                    |
| ----------------------- | --------------------------------------------------------------- |
| React 19                | Builds the interface from components.                           |
| TypeScript 7            | Adds types so mistakes are caught before the app runs.          |
| Vite 8                  | Dev server with instant reload, and the production bundler.     |
| React Router 8          | Maps URLs (`/owner/members`) to screens.                        |
| Tailwind CSS v4         | Styling with utility classes such as `flex`, `p-4`, `bg-primary`. |
| Lucide React            | Icon set.                                                       |
| oxlint                  | Fast linter.                                                    |
| Vitest (dev only)       | Unit and workflow tests for business rules (`npm test`).        |

## Getting started

Requires Node.js 22.22 or newer (developed on Node 26, npm 11).

```bash
npm install      # install dependencies
npm run dev      # start the dev server, then open http://localhost:5173
```

```bash
npm run lint     # lint with oxlint
npm test         # unit + cross-portal workflow tests (Vitest)
npx tsc -b       # type check only
npm run build    # type check + production build into dist/
npm run preview  # serve dist/ locally
```

## Using the app

| URL                     | What you see                                              |
| ----------------------- | --------------------------------------------------------- |
| `/`                     | Choose a portal (temporary, until sign-in exists)         |
| `/owner`                | Owner dashboard                                           |
| `/owner/<module>`       | Owner modules, e.g. `/owner/members`, `/owner/payments`   |
| `/member`               | Member home for the demo member, Ananya Iyer              |
| `/member/<module>`      | Member modules, e.g. `/member/workouts`, `/member/nutrition` |
| `/dev/components`       | UI component catalogue (development only)                 |

In development, a yellow **"Demo preview — not real sign-in"** bar at the top switches
between portals. It is not authentication and does not exist in production builds.

## How the app starts

1. `index.html` runs a tiny script that applies the saved theme before first paint.
2. `src/main.tsx` loads the global CSS and renders `<App />`.
3. `src/App.tsx` wraps the app in `<ThemeProvider>` and `<RouterProvider>`.
4. `src/router.tsx` picks the portal layout (lazy-loaded) and the page from the URL.
   Routes for every module are generated from `src/config/modules.ts`.
5. Pages load data through `src/services/`, which today read mock data.

## Project structure

```
src/
├─ main.tsx, App.tsx, router.tsx   Startup, providers, routes
├─ index.css                       Tailwind, tokens, base styles, reduced motion
├─ config/
│  ├─ brand.ts                     App name, tagline, publisher, storage keys
│  ├─ business.ts                  Locale, currency, timezone, payment methods, contact
│  ├─ features.ts                  Feature flags for optional modules
│  └─ modules.ts                   Module registry: drives routes + navigation
├─ styles/theme.css                Design tokens (light + dark)
├─ components/
│  ├─ BrandMark.tsx
│  └─ ui/                          Reusable UI kit (buttons, inputs, dialog, drawer,
│                                  cards, table, badges, charts, states...)
├─ features/                       Self-contained feature modules
│  ├─ theme/                       Light / dark / system theme
│  ├─ demo-portal/                 Demo-only portal switcher + current member id
│  └─ memberships/                 Membership & payment status badges
├─ layouts/
│  ├─ RootLayout.tsx               Demo bar + scroll restoration
│  ├─ owner/                       Owner sidebar, header, drawer navigation
│  ├─ member/                      Member sidebar, bottom tabs, "More" sheet
│  └─ shared/                      Module navigation, skip link
├─ pages/
│  ├─ owner/OwnerDashboardPage.tsx
│  ├─ member/MemberHomePage.tsx
│  ├─ dev/ComponentsPage.tsx       Development-only catalogue
│  └─ ModulePlaceholderPage, PortalSelectPage, NotFoundPage, RouteErrorPage
├─ services/                       Data access (mock today, Supabase later)
├─ mocks/                          Typed sample data (only services import it)
├─ domain/                         Pure business rules (membership status...)
├─ hooks/useAsync.ts               Loading / error / data for async calls
├─ lib/                            format (money, dates), dates, clock, cn
└─ types/                          common, gym, fitness, navigation
```

**The data flow:** `pages` → `services` → `mocks` (later Supabase). Pages never import mock
data, so replacing the data source does not touch any screen.

## Configuration and white-labelling

| To change                          | Edit                                   |
| ---------------------------------- | -------------------------------------- |
| App name, tagline, publisher       | `src/config/brand.ts`                  |
| Colours, radius, font              | `src/styles/theme.css`                 |
| Currency, locale, timezone         | `src/config/business.ts`               |
| Accepted payment methods           | `src/config/business.ts`               |
| Which optional modules exist       | `src/config/features.ts`               |
| Module names, icons, order, groups | `src/config/modules.ts`                |
| Favicon                            | `public/favicon.svg`                   |

Example: for a US client set `locale: 'en-US'`, `currency: 'USD'`,
`timeZone: 'America/New_York'`. Money is stored in minor units (cents, paise) and
formatted with `Intl`, so any ISO 4217 currency works.

## Theme system

Light, Dark or System, chosen in the header and saved in localStorage
(`emerald-gym:theme`). The `dark` class on `<html>` swaps every token in `theme.css`.
Use `useTheme()` from `@/features/theme` to read or change it.

## Manual testing checklist

1. `npm run dev`, open http://localhost:5173 and pick **Gym owner**.
2. Dashboard shows 10 active members, 3 check-ins today, ₹6,500 revenue this month,
   1 pending payment, a 6-month revenue chart, renewals due and recent payments.
3. Click every sidebar item: each opens its page with the item highlighted.
4. Use **View as → Member** in the yellow bar. Member home shows Ananya's Quarterly plan
   (82 days left), calories, water, next workout, this week's visits and weight trend.
5. Switch Light / Dark / System in either portal, then switch portal: the choice persists.
6. Narrow the window below 768px:
   - owner: menu button opens the navigation drawer; choosing an item closes it;
   - member: bottom tabs appear; **More** opens a sheet with every feature.
7. Keyboard: Tab to "Skip to content"; open a drawer or dialog, press Esc, focus returns.
8. Open `/dev/components` to try every UI component and state.
9. Visit `/owner/nope`: the "Page not found" screen appears.
10. Fitness suite (member, any demo member):
    - **Nutrition**: search a food, add 1.5 servings, edit, duplicate and delete it; log water and undo.
    - **Meal planner**: "Fill week from a template", then "I ate this" twice on a planned meal; calories count once.
    - **Workouts**: start a routine, tick a set (rest timer starts), go back to Workouts (timer keeps counting),
      pause/resume the workout clock, add notes, finish.
    - **Body progress**: log a weight in lb, edit an entry, change the chart range, add a photo (memory only).
    - **Assistant**: ask a suggested question; answers are labelled as predefined demo answers.
11. Payments across portals: owner **Payments → Review**, tick "I verified…", approve; switch the
    demo bar to that member and see it as Paid.

See `docs/DAY_2_TEST_REPORT.md` for what has been tested and `docs/BACKEND_REQUIREMENTS.md`
for the Supabase plan, and [`supabase/README.md`](supabase/README.md) for the
migrations and how to apply them to a Supabase project.

## Deployment

Installable app (PWA): see [`docs/PWA.md`](docs/PWA.md).

Cloudflare + Supabase: see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for build
settings, environment variables, Supabase auth settings, rollback and backups. `npm run build`
writes `dist/` including `dist/_headers` (security headers). On Cloudflare the build refuses to
run without `VITE_DATA_SOURCE`, and refuses a secret Supabase key.
