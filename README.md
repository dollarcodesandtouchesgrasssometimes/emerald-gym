# Emerald Gym

A gym membership management application, and the first app of **Project Emerald Apps**
by Emerald Media: a family of reusable, white-label business applications.

> Status: **foundation only.** The app shell, theme system and brand config are in
> place. Members, attendance, payments and sign-in are not built yet.

## Tech stack

| Tool                                   | What it does                                                  |
| -------------------------------------- | ------------------------------------------------------------- |
| [React 19](https://react.dev)          | Builds the user interface out of components.                  |
| [TypeScript 7](https://www.typescriptlang.org) | Adds types to JavaScript so mistakes are caught before the app runs. |
| [Vite 8](https://vite.dev)             | Dev server with instant reload, and the production bundler.   |
| [Tailwind CSS v4](https://tailwindcss.com) | Styling with utility classes such as `flex`, `p-4`, `bg-primary`. |
| [Lucide React](https://lucide.dev)     | Icon set used across the app.                                 |
| [oxlint](https://oxc.rs)               | Fast linter that flags bugs and bad patterns.                 |

## Getting started

You need [Node.js](https://nodejs.org) (this project was set up with Node 26 and npm 11).

```bash
npm install      # install dependencies (first time, or after package.json changes)
npm run dev      # start the dev server, then open http://localhost:5173
```

Other scripts:

```bash
npm run lint     # check code with oxlint
npx tsc -b       # type check only
npm run build    # type check, then build the production site into dist/
npm run preview  # serve the dist/ build locally to check it
```

## How the app starts

1. The browser loads `index.html`. A tiny inline script reads the saved theme from
   localStorage and adds the `dark` class to `<html>` straight away, so there is no
   white flash for dark-mode users.
2. `index.html` loads `src/main.tsx`, which imports the global CSS (Tailwind plus the
   design tokens) and renders `<App />` into `<div id="root">`.
3. `src/App.tsx` wraps everything in `<ThemeProvider>`, then renders the `<AppShell>`
   layout with the `<HomePage>` inside it.

## Project structure

```
emerald-gym/
├─ index.html              HTML entry; __BRAND_*__ placeholders are filled from brand.ts
├─ vite.config.ts          Vite plugins (React, Tailwind, brand HTML) and the @/ alias
├─ CLAUDE.md               Permanent project rules for developers and Claude
├─ docs/
│  └─ DEVELOPMENT_LOG.md   Record of technical decisions and changes
├─ public/                 Files served as-is (favicon)
└─ src/
   ├─ main.tsx             Starts React
   ├─ App.tsx              Root component: providers + layout + page
   ├─ index.css            Loads Tailwind and the design tokens
   ├─ config/
   │  ├─ brand.ts          App name, tagline, publisher, theme storage key
   │  └─ navigation.ts     Sidebar / tab bar items
   ├─ styles/
   │  └─ theme.css         Design tokens: colours (light + dark), radius, font
   ├─ components/
   │  └─ BrandMark.tsx     Logo + app name, reused in header and sidebar
   ├─ features/
   │  └─ theme/            Light / dark / system theme feature
   │     ├─ index.ts       Public API: import from '@/features/theme'
   │     ├─ theme.ts       Pure helpers: read/save preference, resolve, apply
   │     ├─ theme-context.ts
   │     ├─ ThemeProvider.tsx
   │     ├─ useTheme.ts
   │     └─ ThemeToggle.tsx
   ├─ layouts/
   │  └─ app-shell/        AppShell, Header, Sidebar, MobileNav
   ├─ pages/
   │  └─ HomePage.tsx      Temporary status screen
   ├─ services/
   │  └─ storage.ts        Safe localStorage helpers
   └─ types/
      └─ navigation.ts     NavItem type
```

**Why it is split this way:** each folder has one job. `components/` are reusable building
blocks with no business logic. `features/` are self-contained modules (theme today;
members, attendance and payments later) that can be switched on or off per client.
`layouts/` frame pages, `pages/` compose everything into screens, and `services/` is the
only place that talks to the outside world.

## Branding and white-labelling

To rebrand the app for another client:

1. Edit `src/config/brand.ts`: name, short name, tagline, description, publisher,
   `themeColor`. The `id` namespaces the localStorage key.
2. Edit the colour values in `src/styles/theme.css` (`:root` for light, `.dark` for dark).
3. Replace `public/favicon.svg`.

Components use semantic Tailwind classes (`bg-primary`, `text-muted-foreground`), so they
pick up the new brand automatically.

## Theme system

- The user picks **Light**, **Dark** or **System** with the toggle in the header.
- The choice is saved in localStorage under `emerald-gym:theme`.
- **System** follows the operating system and updates live when the OS setting changes.
- Dark mode works by adding the `dark` class to `<html>`, which swaps every colour token
  defined in `theme.css`. Tailwind's `dark:` variant is wired to the same class.
- Read or change the theme in any component with `useTheme()` from `@/features/theme`.

## Responsive layout

| Screen width        | Layout                                               |
| ------------------- | ---------------------------------------------------- |
| Phone (< 768px)     | Header with brand on top, tab bar fixed at the bottom |
| Tablet (768–1023px) | Sidebar on the left, header with page title          |
| Desktop (>= 1024px) | Same as tablet, with wider content padding           |

## Manual testing checklist

1. `npm run dev` and open http://localhost:5173.
2. Click Light, Dark and System in the header. Colours change immediately.
3. Pick Dark and reload. The page loads dark with no white flash.
4. Pick System, then change your OS dark-mode setting. The app follows without a reload.
5. Narrow the window below 768px. The sidebar hides and the bottom tab bar appears.
   The "Layout" card on the home screen says Phone, Tablet or Desktop.
6. Press Tab to move through the controls. Each one shows a focus ring.

## Deployment

Not set up yet. Cloudflare Pages is planned; `npm run build` already produces the static
`dist/` folder it will serve.
