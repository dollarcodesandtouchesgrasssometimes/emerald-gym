# Development log

Technical decisions and changes, newest first. Each entry says what changed and why.

---

## 2026-12-12 — Profile crash fix and installed-app zoom lock (not deployed)

- **Profile crash.** Root cause: members with no date of birth (common for real members; every
  demo member has one) reached `formatDate('')`, and `Intl` threw "RangeError: Invalid time value",
  which triggered the error boundary. Fixes:
  - `formatDate` returns '' for an empty date (regression test in `lib/format.test.ts`);
  - the profile page shows "Not provided" for a missing date of birth or gender.
- **Zoom lock.** The installed PWA now locks zoom (`features/pwa/installed-zoom.ts`, tested). Browser
  tabs keep accessibility zoom. iOS limits are described in `docs/MOBILE_OPTIMIZATION.md`.

---

## 2026-12-12 — Mobile and PWA optimization (branch `forma-redesign`, not deployed)

Details and real test results: `docs/MOBILE_OPTIMIZATION.md`. No new dependencies.

- Viewport adds `interactive-widget=resizes-content`; pinch zoom stays allowed. `touch-action:
  manipulation` on controls removes double-tap zoom; touch devices get 16px fields (no iOS focus zoom).
- Headers, main padding, tab bar, toasts and update prompt account for safe-area insets.
- Tab bar fits 320px; touch screens get 44px buttons, tabs and toggles via `pointer-coarse:`.
- `Dialog` and right `Drawer` become bottom sheets under 640px; the page behind a modal does not scroll.
- The update prompt waits while a workout, routine edit or payment screen is open.
- Audit: 28 screens at 9 sizes in both themes, no overflow or hidden content.

---

## 2026-12-12 — FORMA redesign (branch `forma-redesign`, not deployed)

Full report: `docs/REDESIGN_REPORT.md`. Checkpoint before the work: tag `pre-forma-redesign`.

- New brand FORMA ("Built for better.") in `config/brand.ts`; `brand.id` is now `forma`, so local
  keys (theme, demo settings, demo fitness data) start fresh once. Original F monogram in
  `components/brand/Monogram.tsx`; favicon and PWA icons regenerated from it.
- Design tokens rewritten (`styles/theme.css`): exact FORMA dark and light palettes, dark by
  default, new tokens (`elevated`, `highlight`, `deep`, `glass`), radius roles and shadows.
  Fonts are self-hosted WOFF2 (Satoshi, Manrope, Anton); licences in `docs/ASSET_LICENSES.md`.
- Brand presets (Emerald, Signature, Performance) replace free accent colours:
  `config/brand-presets.ts`, applied as `--brand-*` variables by `RootLayout`; a test checks AA
  contrast for every preset in both themes.
- Retired from the FORMA product, not deleted: expenses, trainers, automations, AI assistant and
  the standalone calorie tracker (`RETIRED_FLAGS` in `config/features.ts`). Their routes show a
  "not available" page, Settings no longer offers them, trainer fields are hidden. The rest timer
  was removed from workout logging. Daily targets moved into Nutrition (`features/nutrition/TargetsCard`).
- Migration `20261213000100_forma_retire_automations.sql` (local only, needs approval): removes the
  pg_cron job and revokes `run_automations_now` from signed-in users. Rules and messages are kept.
- New: `domain/achievements.ts` (weekly streaks, monthly goals, badges from real visits, workouts
  and records; tested), `TrendChart`, the `highlight` button variant, `TabBar`, `PhotoBanner`,
  PR celebration dialog, high-contrast QR view. No new dependencies (Motion for React was not
  needed; CSS transitions cover the 150–300 ms motion and respect reduced motion).
- Owner dashboard no longer shows expenses or "estimated profit"; analytics shows revenue as
  money received only. Fonts are now precached by the service worker; photos are not.
- Performance: `lib/clock.ts` caches its Intl formatters (one per kind and timezone). Building a
  formatter per call made the demo owner dashboard take about 7 s; it now takes 0.13 s.

---

## 2026-12-11 — Installable app (PWA)

Details and test results: `docs/PWA.md`.

- Added `vite-plugin-pwa` (dev) for the manifest and a Workbox service worker, and
  `@vite-pwa/assets-generator` (dev) to generate icons from `public/favicon.svg`. Why: a standard,
  maintained way to precache the app shell; writing a service worker by hand is easy to get wrong.
- Only the app's own files are cached; no runtime caching, so Supabase data never lands in the
  service worker cache. `npm run check:pwa` enforces this on the build output.
- Updates use "prompt" mode, never an automatic reload, to protect open forms and workouts.
- Fixed: CSP hash of the inline theme script was wrong on Windows (CRLF) builds.

---

## 2026-12-12 — Day 5: production deployment preparation

Details: `docs/DAY_5_REPORT.md`, guide: `docs/DEPLOYMENT.md`.

- The production build now fails fast on Cloudflare when `VITE_DATA_SOURCE` is missing, and on
  a bad or secret Supabase key. Why: a missing variable would otherwise silently ship the demo.
- `dist/_headers` is generated at build time, so the CSP hash of the inline theme script and
  the Supabase origin always match the build (a hand-written file would drift when the brand changes).
- The Supabase config check moved to `lib/supabase-config.ts` (no imports) so `vite.config.ts`
  can run it, following the same rule as `config/brand.ts`.

## 2026-12-12 — Day 4: automations, secure QR check-in, owner tools

Summary and test results: `docs/DAY_4_REPORT.md`.

- **Privacy fix:** owner notes moved from `members` to staff-only `member_notes`, because
  row-level security works per row, not per column: members could read their own record's notes.
- **Starter library:** `scripts/generate-seed.mjs` now also writes `supabase/starter-library.sql`
  (exercises and foods only). The seed skips them if already present.
- **Automations run in the database** (`private.run_automations`) so they work without the app
  open, with a unique de-duplication key per message. Enum additions are a separate migration
  (19) because Postgres cannot use a new enum value in the transaction that adds it.
- **QR check-in:** short-lived random codes, stored as SHA-256 hashes, single use, checked by a
  staff-only function. Chose random server-issued codes over signed tokens so nothing secret is
  needed in the browser and replay protection is a simple `used_at` check.
- **Dependency added: `uqr`** (MIT, zero dependencies) to draw real QR codes as SVG. Writing a
  QR encoder by hand would be several hundred lines of error-prone code.
- **WhatsApp click-to-chat** uses `wa.me` links: free, no account, nothing sent by the app.
- **`services/integrations.ts`** documents the server-side rules for future paid providers;
  everything reports `not_configured`.
- Members list gained selection, export selected and bulk archive (`archiveMembers`).

## 2026-12-11 — Day 3: the app runs on Supabase (backend mode)

**What changed**

- **Switch.** `VITE_DATA_SOURCE=supabase` (in `.env.local`) runs the app on the database;
  without it the demo is unchanged. `src/config/data-source.ts`.
- **Sign-in.** `services/auth.ts`, `features/auth`, `pages/auth`: email and password sign-in,
  sign-up for invited members, password reset, sign-out, session restore. Roles come from
  `profiles` (set only by the database). Portals are guarded; staff and trainers see "No
  access yet". The demo switcher never shows in backend mode.
- **Data layer.** `services/remote/`: after sign-in everything the user may see is loaded
  into the same in-memory shape the services already used, so the 200+ service functions
  and their validation kept their code. Saves diff that shape and push only what changed;
  RLS refusals roll back and show a clear error. Money, renewals, check-in and contact
  changes go through the database functions. **Why:** rewriting every service into
  queries would have touched every screen; this keeps the interfaces and moves the
  enforcement into the database, where it belongs.
- **Migrations 15–16.** Member invitations and account linking (`claim_member_account`),
  first-owner setup (`private.create_gym_with_owner`, SQL Editor only), atomic workout save
  (`replace_session_exercises`), `update_my_goal`.
- **Storage.** Payment proofs and progress photos upload to private buckets and are shown
  through 10-minute signed URLs.
- **Settings and feature flags** are saved to `gym_settings` / `gyms`.
- **Bundle.** `@supabase/supabase-js` is loaded on demand (separate chunk), so the demo
  build does not download it.
- **Tests.** `supabase/tests/app-e2e.mjs` runs the app's services against the migrations
  with RLS (44 checks); `security.mjs` now has 72 checks; 18 new unit tests. PGlite is
  installed with `--no-save` only when running them (not a project dependency).

**Live project (later the same day).** The owner applied the migrations and ran the signed-in
owner and member workflow; it passed after two fixes:
- **Migration 17, explicit table grants.** New Supabase projects no longer grant public
  tables to signed-in users by default, so every table refused them. **Why explicit:** the
  schema no longer depends on a platform default that changed. New tables need a `grant`.
- **Migration 18, payment method defaults.** A gym with empty settings refused UPI and bank
  transfer in the database while the app offered them. Unset methods now follow the app's
  defaults.
Results: `docs/DAY_3_TEST_REPORT.md`.

## 2026-12-11 — Day 3, stage 1: Supabase schema, security rules and dev seed

**What changed**

- **Supabase client.** `src/lib/supabase.ts` is one typed client (`getSupabase()`), set up
  from `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
  - Missing or malformed settings give a safe message that never includes the values.
  - Secret and service-role keys are refused.
  - `.env.example` has placeholders only. `.env.local` stays git-ignored, as it already was.
  - No page or service imports the client yet, so the bundle size is unchanged.
- **Migrations.** 14 ordered files in `supabase/migrations` create 38 tables, all with RLS.
  - Money is `*_minor bigint` plus a `currency_code` domain (ISO 4217).
  - Ids are UUIDs, with `created_at` / `updated_at` on every table.
  - Composite foreign keys keep related rows inside one gym, or inside one member's data.
  - An exclusion constraint stops a member having two membership terms that cover the same day.
  - Partial unique indexes enforce: one payment under review per membership, one open visit
    per member, one workout in progress per member, and each planned item logged once.
- **Business rules as database functions (RPCs).** Each runs as one transaction and checks
  the caller's role first. They mirror the rules in `services/*`.
  - Payments: `record_payment`, `submit_manual_payment`, `approve_payment`, `reject_payment`.
    Receipt numbers come from a counter locked per gym.
  - Memberships: `request_renewal`, `cancel_renewal`.
  - Attendance: `check_in_member`.
  - Workouts and nutrition: `finish_workout_session`, `log_planned_meals`,
    `apply_nutrition_template`.
  - Member self-service: `update_my_contact`, `set_fitness_sharing`.
- **Security.**
  - Role helpers live in a `private` schema that the API does not expose. They are
    SECURITY DEFINER, so the policies never recurse.
  - Profiles can only change `display_name`, enforced by column grants plus a trigger.
  - Owners and staff have **no** access to members' fitness data, food diary or progress
    photos.
  - Trainers can read them only after the member opts in. Only the member can switch this
    on, and changing trainer switches it off.
  - Storage buckets are private: `payment-proofs` (member uploads, staff reads) and
    `progress-photos` (member only).
  - The anonymous role has no table access and cannot call functions.
  - An audit log records changes to business tables (not fitness tables).
- **Development seed.** `scripts/generate-seed.mjs` (`npm run db:seed:generate`) builds
  `supabase/seed.sql` from `src/mocks`: 5,782 fictional rows.
  - Mock ids become stable UUIDs, so `supabase/dev/link-test-accounts.sql` can link
    `@example.test` sign-ins to the seeded owner, trainer and demo members.
  - The seed refuses to run on a database that already has a gym.
- **Types.** `src/types/database.ts` holds the database types, generated from the migrated
  schema. Regenerate them with `supabase gen types` once a project is linked.

**Decisions**

- One Supabase project per client, but `gym_id` stays on every gym-owned row (multi-branch later).
- The settings stay a jsonb document so `store/settings.ts` can load them unchanged.
- Sessions are kept in memory for now (`persistSession: false`). CLAUDE.md forbids tokens in
  localStorage, and Supabase stores them there by default. **This is a decision for the
  sign-in stage.**
- **No new dependency.**
  - `@supabase/supabase-js` was already in `package.json`.
  - The local database checks used an embedded Postgres (PGlite) installed in a temporary
    folder outside the project.
  - Adding PGlite to the project as a dev dependency was not approved in this session.
    With it, the checks could live in the repo.

**Verification**

- All 14 migrations and the seed applied cleanly to an embedded PostgreSQL 17 (PGlite), with
  stand-ins for Supabase's `auth` and `storage` schemas.
- 60 security and workflow checks passed in that database. They covered:
  - member and gym isolation, and owner versus private fitness data;
  - attempts to change your own role or gym, and anonymous access;
  - cross-gym foreign keys;
  - renewal → proof → approval with a receipt;
  - duplicate review, double check-in and duplicate meal logging;
  - finishing a workout, trainer consent, storage folders, archived members, and the
    link script.
- These checks are not in the repo. Nothing has been run against a real Supabase project.
- Lint: pass. TypeScript: pass. Tests: 40/40 (5 new for the config check). Production build:
  pass, bundle unchanged at 391 kB.

---

## 2026-12-11 — Day 2 final: fitness gaps, tests, audit, backend blueprint

**What changed**

- **Exercise library.**
  - "Arms" is split into **biceps** and **triceps**.
  - A **mobility** group is added with 4 mobility exercises (38 exercises in total).
  - Each exercise has a category (strength / cardio / mobility), derived from its main muscle in `domain/workouts.ts`, with a filter.
- **Food database.**
  - A `category` field is added (grains, pulses, dairy, protein-rich and so on) with a filter in the food picker.
  - Six more foods are added (soya chunks, brown bread, cornflakes, walnuts, raw paneer, black coffee), for 60 in total.
- **Workout templates.** Beginner strength and General fitness are added. The programs tab says they are demonstrations, not personalised advice.
- **Meal planner.**
  - "Fill week from a template" now offers every illustrative gym template, with the trainer's plan marked and preselected.
  - Vegan and eggetarian templates are added.
  - Template portions were corrected so their totals match the stated calories (within about 2–6%).
- **Body progress.**
  - A shoulders measurement is added.
  - Entries can be edited (replace semantics, refusing a date that clashes with another entry).
  - The chart has a date range (30 days, 3 months, 6 months, all).
  - A **Last 4 weeks** overview (`getFitnessOverview`) shows workouts, active weeks, training time, volume, gym visits, food-logging days and records. It shows counts only and draws no health conclusions.
- **Active workout.**
  - A workout clock with **pause/resume** (`pausedMs` and `pausedAt` on the session). Paused time is left out of the duration.
  - Notes are saved on blur.
  - The **rest timer** state now lives in a module store, so it keeps running across workout screens. Its bar also shows on the Workouts hub, and the phone vibrates when the rest ends where supported.
- **Member home.** Quick actions (Log food, Workout, Meal plan, Progress), each hidden when its feature flag is off.
- **Demo persistence.**
  - The key is versioned to `demo-fitness:v2`. The old key is removed and non-object rows are ignored.
  - Rows saved before a field existed are read as "no value".
- **Automated tests.**
  - **Vitest 5** added as a dev dependency, with `npm test`.
  - 35 tests in 6 files cover the domain rules and the 10 cross-portal workflows through the real mock services.
- **Responsive fixes.**
  - The exercise list overflowed on phones.
  - Every chart's hidden data table overflowed. Tables ignore `width: 1px`, so `sr-only` now sits on a wrapper.
  - The owner opening-hours grid overflowed at tablet width.
- **Docs.**
  - New: `BACKEND_REQUIREMENTS.md`, `DAY_2_TEST_REPORT.md` and `DAY_2_PROGRESS.md`.
  - Updated: README (tests, manual checklist), CLAUDE.md (`npm test`, the backend access-control rule) and the PRD (module scope, phase status).

**Decision: Vitest (new dev dependency)**

- **What.** Vitest is a test runner that reuses `vite.config.ts`, so the `@/` alias, TypeScript and `import.meta.env` work in tests without extra config.
- **Why.** The brief asked for tests of calculations and business rules, and none existed.
- **Alternatives.** Node's built-in runner cannot resolve the `@/` alias without a loader.
- **Shipping.** Dev-only. Nothing is added to the shipped bundle.
- **Where tests live.** Next to the code they test (`*.test.ts`). The workflow tests import services, never pages.

**Decision: the rest timer moved from component state to a module store**

- **Why.** Members leave the logger to check an exercise or the week view. A timer held in component state reset whenever they did.
- **How.** It uses the existing `createStore` (no new pattern). It does not persist across a reload, since a rest is about a minute long.

**Verification**

- Lint: pass.
- TypeScript: pass.
- Tests: 35/35.
- Production build: pass.
- Browser sweep: 31 screens at 375 / 768 / 1024 / 1440 px, with no overflow, no error states and no console errors after the fixes. The hand-tested flows are listed in `DAY_2_TEST_REPORT.md`.

---

## 2026-12-11 — Day 5: member fitness suite (nutrition, planner, workouts, progress, assistant)

**What changed**

- **Nutrition tracker** (`/member/nutrition`). It is a daily diary with:
  - a calories-left ring and protein, carbohydrate and fat bars;
  - breakfast, lunch, snacks and dinner sections;
  - date navigation (today and earlier only);
  - a food picker drawer with search, Recent, All foods, Meals and My foods, a diet filter, and quantity as servings or grams with live macros;
  - add, edit, duplicate and delete for entries;
  - "copy yesterday's meal" and "save as meal";
  - custom foods;
  - a water card.
  The 54 starter foods (Indian and international) are marked as illustrative everywhere.
- **Calories & targets** (`/member/calories`). This screen has:
  - a 7-day summary with averages, a chart and a table;
  - target editing, which accepts 1,200 to 5,000 kcal and checks that macros fall within 15% of the calories;
  - "use my trainer's targets";
  - a BMR/TDEE estimate using Mifflin–St Jeor × activity factor. It suggests a gradual goal (−15% / 0 / +10%), never goes below 1,200 kcal (1,500 for male), and sets protein at 1.6 g/kg and fat at 27%.
  It is labelled as an estimate, not medical advice. Members choose whether to apply it.
- **Water** (`/member/water`). This screen has:
  - quick-add buttons;
  - custom amounts;
  - a per-entry list with delete;
  - a goal stepper (1–6 L);
  - a glass-size setting;
  - a 7-day chart.
- **Meal planner** (`/member/meal-plan`). This screen has:
  - a weekly planner with day totals against the target;
  - plan or edit a meal from foods or saved meals;
  - copy a meal or a whole day to other days, including next week;
  - "fill empty slots from my trainer's plan";
  - a dietary preference setting.
  Planned meals stay separate from the diary. "I ate this" copies them into the log. Each planned item can be logged only once (`NutritionLogEntry.plannedItemId`), so logging twice never doubles calories.
- **Workouts** (`/member/workouts`). The screen has four tabs: This week, Routines, History and Records.
  - Routines can be created, edited, reordered, scheduled on weekdays, duplicated and deleted.
  - Gym programs (Full body, Upper/Lower, Push/Pull/Legs, Conditioning) can be added as routines.
  - Trainer-assigned routines are read-only apart from their schedule. Members can make an editable copy.
- **Workout logger** (`/member/workouts/session/:id`). It works set by set:
  - sets are prefilled from last time's weights;
  - "last time" and best estimated 1RM are shown;
  - sets and exercises can be added or removed;
  - exercises can be reordered;
  - a set is ticked as done, which starts the rest timer;
  - finish and discard are available.
  The rest timer has start, pause, resume, reset and ±15 s. It uses `performance.now()` so it stays accurate. Unticked sets are dropped when a workout is finished. New records are announced.
- **Exercise library** (`/member/exercises`). It has:
  - 34 exercises with search;
  - muscle, equipment and difficulty filters;
  - steps;
  - the member's own records and a chart.
  Icon placeholders stand in for media. No photos or videos are bundled.
- **Body progress** (`/member/progress`). This screen has:
  - weight and six measurements, with upsert by date;
  - start, current and 30-day change for each;
  - trend charts;
  - weight, body-fat and waist goals with progress bars;
  - kg/lb and cm/in units;
  - entry history with delete;
  - progress photos.
- **Fitness assistant** (`/member/assistant`). It is a chat with suggested questions and conversation history (open and delete). Answers come from `services/assistant-demo.ts`, which **is not AI**: it picks predefined answers by keyword and fills a progress summary from the member's own logs. The page carries a "Demo answers, not AI" notice, and every reply carries a "Predefined demo answer" badge. `services/assistant-provider.ts` defines the `AssistantProvider` interface and the rules any future AI provider must follow; a real provider must run on a server and never put a key in the browser. `screenQuestion()` runs before any provider. It answers medical or extreme-diet questions with a referral instead of advice. The module stays optional through the `aiAssistant` flag.
- **Home** now shows today's routine (or the next one, an active workout, or one done today), nutrition against targets, water with add and undo, a weight snapshot with goal, and an assistant link. Each card is hidden when its feature flag is off.
- **Owner integration.**
  - Workout templates assigned to a member show up as trainer routines.
  - Nutrition templates provide targets ("use these targets") and planner meals.
  - `NutritionTemplateMeal.items` (optional) holds the foods. The owner template card shows how many foods each meal has.
- **Profile** has a "Reset my fitness data" action.

**New and changed files**

- Types: `types/fitness.ts`, which was rewritten as routines, sessions, foods, diary, planned meals, profile, measurements, photos and conversations. The old `WorkoutPlan` and `WorkoutLog` types are gone.
- Mocks: `mocks/fitness.ts`, which now has 14 days of diary and water, sessions derived from attendance, and monthly measurements.
- Pure rules:
  - `domain/nutrition.ts` covers macros, diet compatibility and the energy estimate;
  - `domain/workouts.ts` covers Epley 1RM (1–10 reps only), volume and personal records;
  - `lib/units.ts` covers unit conversion and formatting.
- Services:
  - `services/nutrition.ts` was rewritten;
  - `services/workouts.ts`, `services/body-progress.ts` and `services/assistant.ts` are new, along with the provider and demo files;
  - `services/shared.ts` gains `requireMember`;
  - `logWater` was removed from `member-portal.ts`. It recorded undo as negative entries; undo now deletes the last entry.
- Features: `features/nutrition` (picker drawer, custom food dialog, macro summary), `features/workouts` (exercise picker and filters, thumbnails, rest timer), and `DateStepper` in `features/member-app`.
- Pages: eight new member pages plus the routine editor and session pages, registered in `router.tsx`. Module descriptions in `config/modules.ts` are updated.

**Decision: demo persistence for fictional fitness records** (an explicit exception to "no personal data in localStorage")

- **Why.** Fitness logging is something members do every day. A demo that forgets each meal and set on reload cannot be evaluated.
- **What is saved.** Only the fitness tables (`FITNESS_TABLES` in `services/mock-db.ts`), and only rows that belong to the fictional demo members in `DEMO_MEMBER_IDS` (`mocks/anchor.ts`).
- **How.** The data is saved under `emerald-gym:demo-fitness:v2` with a 400 ms debounce.
- **What is never saved.** Membership, payment and contact data. **Progress photos are never saved or sent anywhere.** They live in an in-memory table (`progressPhotos`), are downscaled in the browser with a canvas, and vanish on reload.
- **Reset.** "Reset sample data" (owner settings) or "Reset my fitness data" (member profile) restores the seed.
- **With Supabase,** this whole section is deleted.
- **Bug found while testing.** The store was created before the persistence constants were defined, so saved data was silently ignored on reload. The store is now created after them, and a dev-only warning logs ignored saved data.

**Verification**

- `npm run lint`: exit 0, no findings.
- `npx tsc -b`: exit 0.
- `npm run build`: success.
- Browser checks on a development build (demo personas), at phone 375 px, tablet 768 px and desktop, in dark and light:
  - logging a planned dinner with "I ate this" (it then disappears from "Planned for today", and the planner shows it as Logged);
  - adding a food by search and servings, then editing and deleting it;
  - "fill week from trainer plan", which added 13 meals to empty slots only;
  - starting a routine (prefilled from last time), editing a weight, ticking a set (rest timer started, pause held the time, record trophy shown) and finishing it (unticked sets dropped);
  - logging a weight in lb (converted to kg) and adding a photo, then confirming it is not in localStorage;
  - an assistant progress summary, and a medical question that got the referral;
  - a reload that kept the fitness data;
  - "Reset my fitness data";
  - owner Fitness Plans still rendering.
  There were no console errors.

**Known limitations**

- Food values are illustrative and not from a verified nutrition database. Brands and barcodes are not supported.
- The energy calculator uses one equation. It ignores body composition, and its result is an estimate only.
- The assistant has keyword-matched predefined answers only. The medical screen is a keyword filter, not a classifier.
- There are no exercise images or videos, only icon placeholders.
- Calories burned, step counts, reminders and the shopping list are not built.
- Workouts can be logged only for "now" (there is no back-dating).
- Photos are lost on reload by design.
- Persistence is per browser and only for the four demo members. Other members' fitness changes reset on reload.
- There are still no automated tests (Vitest is recommended next, starting with `domain/nutrition.ts` and `domain/workouts.ts`).

---

## 2026-12-10 — Day 4: member portal core (membership, payments, attendance)

**What changed**

- **Navigation.** Phones get five bottom tabs (Home, Nutrition, Workout, Progress, Profile)
  and a header bell with the unread count. The old "More" drawer is gone: membership, card,
  payments and attendance open from Home and Profile, and Profile lists every other feature.
  Tablets and desktops keep the sidebar with a wider content area (`max-w-5xl`). Sub-pages
  highlight their parent tab (Payments -> Profile).
- **`services/member-portal.ts` (new).** Every function takes the member's id and only reads or
  changes that member's records; another member's receipt or membership returns "not found".
  This is an ownership check in the UI layer, not security: real protection comes with Supabase
  Auth and row-level security.
- **Screens** (`pages/member/`): Home (alerts, membership card, days-left ring, today's
  workout, nutrition, water +/-, visits this week, announcements), Membership (current and next
  term, plan picker with savings, cancel an unpaid renewal, history), Membership card (demo QR),
  Payments (dues and history with statuses), Pay (UPI/bank transfer with reference and screenshot
  preview, simulated card/wallet checkout, cash), Receipt (printable), Attendance (month calendar,
  stats, history, simulated QR check-in), Notifications (inbox, mark read), Profile (personal
  details, contact and goal form, appearance and unit preferences, gym support, opening hours).
- **`features/member-app/`**: `MembershipCard`, `DemoQrCode`, `MemberAlerts`, `MemberPageHeader`,
  `StatTile`, `NotificationBell`.
- **Shared data.** Member actions use the same in-memory records as the owner portal: a member's
  transfer appears in the owner's review queue (with the uploaded screenshot), approving it marks
  the member's payment paid and creates the receipt, and a member's QR check-in shows in owner
  attendance.
- **Preferences** (`store/member-preferences.ts`): weight and length units and water glass size,
  saved on the device. Display choices only, no personal data.
- `ReceiptDocument` moved to `features/payments` so both portals print the same receipt.
  `PaymentStatusBadge` accepts reworded labels (members see "Being verified", not "Needs review").
- Theme tokens: `animate-rise` and `animate-pop` (used only with `motion-safe:`).

**Simulations and limits (labelled in the UI)**

- The membership-card QR is a decorative, non-scannable pattern: a real code must be signed and
  short-lived, which needs a backend.
- The gym payment QR is a placeholder; no payment code is generated.
- Card and wallet checkout is a simulation with a chosen outcome; no card details are collected.
- Uploaded screenshots stay in memory for the session only. A transfer is marked paid only after
  the owner confirms the money arrived.
- Notifications are in-app only; push and WhatsApp are not connected.
- Nutrition, Workout and Progress tabs still show the module placeholder; they are the next phase.

**Checks**

- `npm run lint`, `npx tsc -b` and `npm run build`: all pass.
- Browser tests on the production build at 375, 768 and 1280 px, light and dark: every member
  route renders without horizontal overflow or console errors. Tested journeys: renew -> UPI
  payment with reference and screenshot -> owner approves -> member sees Paid, receipt and
  notification; simulated card payment declined then succeeded -> receipt; QR check-in -> owner
  attendance; profile validation; glass-size preference; another member's receipt and membership
  ids show "not found". Personas (Sneha expiring, Priya payment issues, Arjun renewal booked)
  were tested on a development-mode build, since the demo switcher only exists in development.

---

## 2026-12-10 — Day 3: complete owner portal (mock services)

### Summary

Every owner module now works end to end on mock data: dashboard, members (with profiles,
CSV import/export), membership plans, payments (manual, proof review, simulated gateway,
receipts), attendance (desk and simulated QR check-in), analytics, expenses, trainers,
fitness plan templates, announcements, automations and business settings. Related screens
update each other through one shared in-memory database. No backend, no external services
and no new dependencies.

### Decisions

**1. One in-memory mock database with change notifications** (`services/mock-db.ts`)
- All services read and write one `MockDatabase`. `mutate()` changes it and bumps a
  version number; `useAsync` subscribes to that version and refetches in the background.
  Recording a payment therefore updates the dashboard, member profile, outstanding list
  and analytics without page-specific wiring. Supabase will replace this file; the
  service signatures stay.
- The database is **not** saved to localStorage (CLAUDE.md: no personal data in browser
  storage). Demo changes reset on reload, and the demo bar says so.
- Services throw `ServiceError(message, fieldErrors)`; `hooks/useAction.ts` runs an
  action, shows the success toast **only after the service confirms**, and returns field
  errors for forms. This is the pattern for every button that changes data.

**2. Business settings store** (`store/`, `config/business.ts`, `config/features.ts`)
- `createStore` is a tiny `useSyncExternalStore` store. `store/settings.ts` keeps business
  profile, opening hours, branding (logo preview, accent), regional format, payment
  methods, check-in rules, notification channels and feature flags. Settings are business
  configuration, not personal data, so they persist in localStorage (`<brand>:settings:v1`).
- Formatting (`lib/format.ts`) and the clock read the live regional settings.
- Feature flags filter navigation (`getModules(portal, flags)`) and every module route is
  wrapped in `ModuleGate`, which shows a "turned off" page with a link to Settings.
- Changing the currency resets demo data (amounts are relabelled, never converted) after
  a confirmation that says so.

**3. Payments: honest states**
- Statuses: pending, under review, paid, rejected, failed. Only **paid** counts as revenue.
- A screenshot is never proof. Approving a manual transfer requires ticking "I checked
  my bank/UPI app and the money arrived" (`settlementVerified`); the service refuses
  without it and blocks over-collection.
- Gateway payments exist only as a labelled simulation dialog (success/failure outcomes).
  Receipts are printable demo receipts; dark theme tokens apply on screen only, so prints
  are always light.

**4. Attendance QR is a simulation**
- QR check-in validates a demo `EMERALD-DEMO:<code>` string. The screen states it is not a
  secure production system (no signing, expiry or replay protection).

**5. Messaging is simulated, and says so**
- In-app delivery is "simulated"; WhatsApp and push are recorded as "not connected" and
  nothing is sent. Channel badges, the automations notice and the delivery log show this.
- Automations can be previewed ("who gets it today") and run on demand; there is no
  scheduler.

**6. Metrics come from the data**
- Dashboard and analytics are calculated from payments, expenses, memberships and
  attendance for the chosen range (with comparison to the previous period). Seed data was
  rebalanced (163 members, realistic salaries and rent) so the sample gym is profitable
  and the numbers make sense together. Attendance history starts 90 days back; the chart
  says when records start.

**7. UI kit additions** (`components/ui`)
- Select, Textarea, Checkbox, Switch, FieldGroup, Tabs (ARIA), Pagination, ConfirmDialog,
  Notice (including a "simulation" tone), toasts, DescriptionList; Dialog sizes, Drawer
  widths, DataTable mobile cards and an `xl` column breakpoint. `lib/csv.ts` handles CSV
  with a formula-injection guard; `lib/date-ranges.ts` holds report presets.
- Shared feature components: member form drawer, CSV import, member checklist, record /
  review payment, gateway simulation, assign membership, check-in, QR panel, channel
  status badge, delivery log.

### Verification

- `npm run lint`: no findings. `npx tsc -b`: exit 0. `npm run build`: success.
- Browser (production preview): 19 routes (all owner modules, a member profile, a receipt,
  settings sections, member home) render with a heading, no console errors and no page-level
  horizontal scrolling at 375, 800 and 1280 px. Dark theme on desktop, light on phone.
- Flows checked: approve blocked until settlement is confirmed, then approval issues a
  receipt and the dashboard revenue and alerts update; add member (validation, focus moves to
  the first invalid field, success); desk check-in; QR simulation notice; publish an
  announcement (WhatsApp logged as not sent); add expense updates totals; turning a module off
  removes it from navigation and its URL shows the "turned off" page.
- Fixes found while testing: absolutely positioned table cells widened the page (table
  scroller is now `relative`); settings tabs and page-header actions could force sideways
  scrolling on tablets; seed data was rebalanced so the sample gym is profitable.

### Known limitations / technical debt

- Still no authentication; `/owner` is open to anyone. Required before real data.
- Data resets on reload by design. Logo preview is a data URL in settings (200 KB limit),
  not real file storage.
- The payment QR in Settings is a placeholder, not a scannable code.
- WhatsApp, push, gateway payments, scheduled automations and QR verification all need
  the backend phase.
- Member portal modules other than home are still placeholders.
- No automated tests yet; services and `domain/` are the first candidates.

---

## 2026-12-10 — Day 2: two portals, config, mock data and UI kit

### Summary

Routing with separate **owner** and **member** portals, centralized business config and
feature flags, typed mock data behind a service layer, a reusable UI kit, a working owner
dashboard and member home, and placeholder pages for the other 24 modules. Product
requirements are in `docs/PRODUCT_REQUIREMENTS.md`.

### New dependency

- **react-router 8.5.4** — maps URLs to screens. Peer deps: React >= 19.2.7, Node >= 22.22.
  Only runtime dependency added today.

### Decisions

**1. Data router with a module registry** (`src/router.tsx`, `src/config/modules.ts`)
- `createBrowserRouter` + `RouterProvider`. Every module of both portals is one entry in
  `config/modules.ts` (label, path, icon, group, description, planned features, optional
  feature flag). Routes, sidebars, mobile navigation and placeholder pages are generated
  from it, so adding or hiding a module is one edit.
- Each portal's layout and home page are lazy-loaded (separate chunks), so owners do not
  download member code and vice versa.

**2. Two layouts, one design system**
- *Owner* (`layouts/owner/`, evolved from the Day 1 app shell via `git mv`): desktop-first
  sidebar grouped by Overview / Members / Finance / Team / Engagement / System; on phones a
  menu button opens the same navigation in a left drawer.
- *Member* (`layouts/member/`): mobile-first. Bottom tabs (Home, Workouts, Nutrition,
  Progress, More) with a "More" bottom sheet; slim sidebar from 768px; content in a
  centred reading column using Tailwind container queries (`@container`, `@xl:`) so cards
  respond to the space they have, not the window.
- Shared: `layouts/shared/ModuleNav.tsx` (grouped NavLinks), `SkipLink.tsx`.

**3. Demo portal switcher — not authentication** (`features/demo-portal/`)
- A yellow "Demo preview — not real sign-in" bar with Owner / Member links, rendered only
  when `import.meta.env.DEV` is true; production builds strip it (verified).
- `/` is a "Choose a portal" page in all builds while sign-in does not exist.
- `useCurrentMemberId()` returns demo member `m01` today; it is the single place real
  auth will plug in.

**4. Business config and feature flags** (`config/business.ts`, `config/features.ts`)
- Locale `en-IN`, currency `INR`, timezone `Asia/Kolkata`, week start, legal name, contact,
  address, accepted payment methods. Feature flags hide optional modules from navigation
  and routing.

**5. Money and dates** (`lib/format.ts`, `lib/dates.ts`, `lib/clock.ts`)
- Money is `{ amountMinor, currency }`: integer paise/cents avoid floating-point errors.
  The minor-unit factor comes from `Intl` (100 for INR/USD, 1 for JPY, 1000 for KWD), so
  any ISO 4217 currency works without per-currency code.
- All display goes through `Intl.NumberFormat` / `Intl.DateTimeFormat` with the configured
  locale, so `en-IN` shows ₹1,25,000 and `en-US` would show $125,000.
- Calendar dates (`'2026-12-10'`) are formatted in UTC so they never shift by a day;
  timestamps are formatted in the business timezone.
- `lib/clock.ts` is the single source of "now". It is frozen at 10 Dec 2026, 6 pm IST,
  so mock data always tells a consistent story.

**6. Mock data behind a service layer** (`mocks/`, `services/`, `domain/`)
- `types/gym.ts`, `types/fitness.ts`: typed model for members, plans, memberships,
  payments, attendance, trainers, expenses, announcements, exercises, workout plans and
  logs, foods, nutrition and water logs, targets and body measurements.
- Consistency is built in: membership end dates come from plan duration; each membership
  has exactly one payment for its price; attendance (seeded random, 42 days) only exists
  while a membership is valid; workout logs come from the demo member's check-ins;
  salary expenses equal trainer salaries. Verified in the browser: 0 broken references,
  0 duplicate ids.
- Screens only call async functions in `services/` (which add a short simulated delay
  and return copies). Switching to Supabase means rewriting the service bodies only.
- `domain/membership.ts` holds pure business rules (status, days remaining) that stay the
  same with any data source.
- `hooks/useAsync.ts` tracks loading / error / data and ignores stale responses.

**7. Reusable UI kit without new dependencies** (`components/ui/`)
- Button / ButtonLink, Input (label, hint, error wired with `aria-*`), Dialog and Drawer
  on the native `<dialog>` element (focus trapping, Esc, inert background, focus return —
  verified), Card, DataTable (typed columns, responsive column hiding), StatusBadge
  (colour + text), StatCard, PageHeader (sets the tab title via React 19 `<title>`),
  BarChart / LineChart / ProgressRing / ProgressBar (CSS/SVG with hidden data tables for
  screen readers), EmptyState / LoadingState / Skeleton / ErrorState, AsyncView.
- Why no chart library or shadcn/ui yet: today's charts are simple; Recharts (~100 KB)
  and shadcn/Radix can be added behind the same props when a module needs them.
- `/dev/components` is a development-only catalogue for testing every component.

**8. Design tokens extended** (`styles/theme.css`)
- Added `warning`, `danger`, `danger-foreground`, `info` and `chart-1..4`, light and dark.
- Global `prefers-reduced-motion` rule disables transitions and animations.

### Changed / removed Day 1 code

- `layouts/app-shell/*` moved to `layouts/owner/*` (AppShell → OwnerLayout, Header →
  OwnerHeader, Sidebar → OwnerSidebar) and `MobileNav` → `layouts/member/MemberTabBar`.
- `config/navigation.ts` replaced by `config/modules.ts`; `NavItem` replaced by `AppModule`.
- `pages/HomePage.tsx` (the temporary Day 1 status screen) removed; the owner dashboard and
  member home replace it.
- `BrandMark` takes a `subtitle` instead of `showTagline`.
- Theme system unchanged.

### Verification

- `npm run lint`: exit 0, no findings. `npx tsc -b`: exit 0.
- `npm run build`: success. Main JS 359.9 kB (113.9 kB gzip); portal chunks 2–18 kB.
- Browser (dev and production preview): both portals, all navigation, 404 page, owner
  drawer and member "More" sheet (open, Esc closes, focus returns), dialog focus,
  light/dark persisted across portals, phone 375px / tablet 768px / desktop with no
  horizontal scrolling, no console errors in a clean load, demo bar and `/dev/components`
  absent from production.

### Known limitations / technical debt

- No real authentication or role protection: anyone can open `/owner`. Must be fixed
  with Supabase Auth before real data.
- Mock clock is frozen at 10 Dec 2026; set `USE_FIXED_CLOCK = false` with real data.
- Mock timestamps carry the IST offset; the sample gym is in India.
- The mock roster is a 12-member sample, so revenue is small relative to the sample
  expenses. Expenses are not shown on the dashboard for that reason.
- Route changes do not yet move focus or announce the new page to screen readers.
- Charts are basic (no axes or tooltips beyond `title`).
- No automated tests yet; `domain/` and `lib/` are ready for Vitest.
- The main bundle includes all Lucide icons used by the module registry (~360 kB raw).
- The Vite DevTools pill (dev only) overlaps the member tab bar's first item on phones.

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
