# FORMA redesign report

Branch `forma-redesign` (not committed, not deployed). The state before the redesign is tagged
`pre-forma-redesign`. Screenshots are in `docs/redesign/`.

## 1. Brand

- **Name and line:** FORMA, "Built for better." Set in `src/config/brand.ts` and
  `src/config/business.ts`. The repository and package keep the name emerald-gym.
- **Mark:** an original geometric F (a stem plus two slanted bars) in
  `src/components/brand/Monogram.tsx`. `BrandMark` pairs it with an uppercase Manrope wordmark.
- **Icons:** `public/favicon.svg` is a mint F on a near-black tile. The PWA icons were
  regenerated from it with `npm run pwa:icons`.
- **White-label:** a gym's own logo still replaces the mark everywhere (Settings, Branding).

## 2. Design system

| Area | What changed |
| --- | --- |
| Colours | The exact FORMA dark and light palettes live in `src/styles/theme.css`. **Dark is the default.** New tokens: `elevated`, `deep`, `mint`, `lime`, `highlight`, `glass`. |
| Presets | Three presets, Emerald (the default), Signature (champagne) and Performance (lime), are defined in `config/brand-presets.ts`. A test checks WCAG AA contrast for each one in both themes. Settings shows them as swatch cards in place of the free accent colours. |
| Type | Satoshi for the UI and Manrope for headings and numbers (`font-display`, `stat-number`). Anton (`font-athletic`) appears only on photo heroes. All three are self-hosted WOFF2 and precached for offline use. |
| Surfaces | Cards have a 1.25 rem radius and soft shadows. The glass panels (`glass`) carry a fine grain overlay (`grain`), and `brand-gradient` is used for hero figures. |
| Components | Buttons are pill-shaped and gain a `highlight` (lime) variant. Tabs are pills. Inputs, tables, dialogs, drawers, toasts and empty states were all restyled. |
| Charts | A new `TrendChart`: a smooth area line with a glow, a reveal animation and an accessible data table. |
| Motion | Transitions of 150–300 ms (rise, pop, celebrate, reveal). All of them switch off under reduced motion. |
| Navigation | The owner sidebar has grouped sections and is always dark. On phones, both portals use a floating pill tab bar: owner tabs are Home, Members, Attendance, Finance and More; member tabs are Home, Workout, Nutrition, Membership and Profile. |

## 3. Screens

- **Sign-in and portal picker:** a full-bleed gym photo with a translucent glass panel, and
  "BUILT FOR BETTER." in large type on desktop.
- **Owner dashboard:**
  - A greeting with quick actions and an alerts strip.
  - A connected 2x2 panel of key figures: revenue this month (on the gradient), active members,
    today's check-ins and outstanding dues.
  - A 12-month revenue trend labelled "Revenue, not profit".
  - Lists of renewals due and the largest outstanding balances.
  - Retention over 90 days plus the renewal rate.
  - Recent activity, shown as a table on desktop and a list on phones.
  - Every figure comes from real records. Nothing is estimated.
- **Analytics:** the expense and "profit" figures are removed. Revenue is described as money
  received, and an outstanding-dues card is added.
- **Member home:**
  - A greeting with a streak pill, and a week strip that marks visit and workout days.
  - A photo hero for the next workout.
  - Rings for training, food and water.
  - A preview of the membership card.
  - Monthly goals, achievements and gym announcements.
- **Workouts and nutrition:** photo banners, cover images for programs and routines, and daily
  targets in a drawer inside Nutrition.
- **Membership card:**
  - A metallic emerald card with grain, an oversized monogram and a reflection that follows the
    pointer.
  - The secure check-in code is unchanged. In real mode it is a one-time code from the server
    that expires within a minute.
  - New **high-contrast view:** the same code full screen on white, for bright light or dim
    scanners. It closes with Escape or the close button.

## 4. New functionality (from real data only)

- **Streaks and goals** (`domain/achievements.ts`, tested):
  - Weekly visit and workout streaks.
  - Monthly goals of 12 visits and 12 workouts.
  - 10 badges earned from check-ins, logged workouts and personal records.
- **Personal record celebration:** a short dialog appears after a workout that set new records.
- There are no leaderboards, and no wearable, sleep, recovery or health scores.

## 5. Removed from the active product (kept in code and database)

- **Owner:** expenses, trainers (assignment fields are hidden as well), automations and the AI
  assistant.
- **Member:** the AI assistant, the standalone calorie tracker and food library pages, and the
  rest timer.
- **How it works:** these modules are listed in `RETIRED_FLAGS` (`config/features.ts`).
  - Their navigation entries disappear.
  - Their routes show "not available".
  - Settings no longer offers them.
- **Data:** no tables or records were deleted.

## 6. Backend

There are no applied changes. One migration has been prepared locally:
`supabase/migrations/20261213000100_forma_retire_automations.sql`.

- It removes the daily automation job if migration 21 was ever applied. Migration 21 is not
  applied on the live project.
- It stops signed-in users from running automations.
- Rules and messages are kept.

The database security tests were updated and pass: 106 of 106, run in an embedded Postgres.
**Applying this migration to the live project needs the owner's approval.**

Authorization policies were not changed.

## 7. Assets

- 10 Unsplash photos are stored locally as WebP. Fonts: Satoshi (ITF Free Font Licence),
  Manrope and Anton (SIL OFL). Details are in `docs/ASSET_LICENSES.md`.
- Pinterest boards were used as inspiration only.
- Photos are not precached. They load when the device is online.
- **No new npm dependencies.**

## 8. Validation

| Check | Result |
| --- | --- |
| `npm run lint` | pass |
| `npx tsc -b` | pass |
| `npm test` | 85 of 85 pass (14 files; new: brand presets, achievements, retired flags) |
| `npm run build` | pass |
| `npm run check:pwa` | pass: 4 icons, 112 precached files, no runtime caching (Supabase is never cached) |
| Database security tests | 106 of 106 pass |
| Screens | checked at 360, 390, 768, 1024 and 1440 px in dark and light, with no horizontal overflow |

**Performance fix found during testing:** the clock helpers created a new date formatter on
every call. Caching the formatters (`lib/clock.ts`) cut the owner dashboard calculation from
about 7 s to 0.13 s in demo mode.

## 9. Known limitations

- Changing the brand id to `forma` gives the theme, demo settings and demo fitness data new
  browser storage keys, so they start fresh once.
- In real mode, the gym's display name comes from the database ("Emerald Gym") until the owner
  changes it in Settings.
- The Satoshi italic font file was deleted by mistake during asset preparation. It is not used.
  If italics are ever needed, it can be downloaded again for free from Fontshare.
- Screens not listed in section 3 (payments, attendance, plans, progress, meal plan and water)
  use the restyled UI kit but did not get their own layouts.
- Raw white is used only in the high-contrast QR view and in the card's sheen, on purpose.
