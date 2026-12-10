# CLAUDE.md — Emerald Gym

Permanent instructions for anyone (human or AI) working on this codebase.

## What this is

Emerald Gym is the first app of **Project Emerald Apps** by Emerald Media: reusable,
modular, white-label business applications. Treat every piece of code as something a
future client app will reuse. Prefer clear, maintainable code over clever code.

The owner is learning application development. When making a significant technical
decision, briefly explain what it is, why it is needed, which files change, and how it
helps the reusable foundation.

## Stack

- React 19, TypeScript 7 (native compiler), Vite 8
- Tailwind CSS v4 via `@tailwindcss/vite` (no `tailwind.config.js`; config lives in CSS)
- Lucide React for icons
- oxlint for linting
- Planned, not yet added: shadcn/ui (when a screen needs its components), routing,
  Supabase/PostgreSQL, Cloudflare Pages deployment, Capacitor mobile packaging

## Commands

```bash
npm install        # install dependencies
npm run dev        # dev server at http://localhost:5173
npm run lint       # oxlint
npx tsc -b         # type check only
npm run build      # type check + production build into dist/
npm run preview    # serve the production build locally
```

Before finishing any change, run `npm run lint` and `npm run build` and report the real
results, including failures.

## Folder structure (src/)

| Folder        | Holds                                                                 |
| ------------- | --------------------------------------------------------------------- |
| `config/`     | Brand identity and app-wide config (navigation). Plain data only.     |
| `styles/`     | Design tokens (`theme.css`).                                          |
| `components/` | Reusable, feature-agnostic UI pieces (no business logic).            |
| `features/`   | Self-contained feature modules. Each exposes a public `index.ts`.     |
| `layouts/`    | Page frames such as the app shell (header, sidebar, mobile nav).      |
| `pages/`      | Screens. A page composes layouts, components and features.            |
| `services/`   | Code that talks to the outside world (storage now, Supabase later).   |
| `types/`      | Types shared by several folders. Feature-only types stay in the feature. |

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

## Scope boundaries (until the owner says otherwise)

Not yet: authentication, real databases, payments, attendance, membership management,
PWA service workers, external backend integrations, deployment.

## Process

- Never commit or push without the owner's explicit approval.
- Do not modify unrelated files or remove existing functionality without explaining why.
- Record notable technical decisions and changes in `docs/DEVELOPMENT_LOG.md`.
- Do not claim something works unless it has been tested.
