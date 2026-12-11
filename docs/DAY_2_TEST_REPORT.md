# Day 2 final: test report

Date: 2026-12-11. Environment: Windows 11, Node 26.13.1, npm. Browser checks ran in the
Claude desktop app's built-in Chromium browser against a development build
(`vite build --mode development`) served locally on port 4174. The mock clock is pinned to
10 Dec 2026, 18:00 IST.

## 1. Automated checks (all actually executed)

| Check | Command | Result |
| --- | --- | --- |
| Lint | `npm run lint` (oxlint) | Pass, 0 warnings, 0 errors |
| TypeScript | `npx tsc -b` | Pass |
| Unit + workflow tests | `npm test` (Vitest 5) | **35 passed, 0 failed** in 6 files |
| Production build | `npm run build` | Pass (see the final report for bundle sizes) |

### What the tests cover

| File | Covers |
| --- | --- |
| `src/domain/nutrition.test.ts` | Serving scaling (including fractions and zero), macro totals, missing foods, diet compatibility, Mifflin–St Jeor BMR, TDEE/deficit, 1,200 kcal floor, age calculation |
| `src/domain/workouts.test.ts` | Epley 1RM limits, volume and set counts from completed sets only, personal records ignoring unfinished sessions, exercise category |
| `src/domain/membership.test.ts` | Days remaining, upcoming/active/expiring/expired transitions, current term selection, paid vs under-review balance, overdue rule, discount rounding |
| `src/lib/units.test.ts` | kg↔lb and cm↔in round trips, INR money formatting with Indian grouping, number and litre formatting |
| `src/config/features.test.ts` | Modules without flags are always on; the AI assistant can be switched off on its own |
| `src/services/workflows.test.ts` | The 10 cross-portal workflows (below), renewal booking, duplicate-claim refusal, approval requiring settlement confirmation, no double approval/rejection, planned-meal logging only once, water totals and undo, a member cannot open another member's workout |

## 2. Cross-portal workflows

| # | Workflow | Service test | Browser |
| --- | --- | --- | --- |
| 1 | Owner creates a member and assigns a membership | ✓ | Earlier days ✓ |
| 2 | Member submits a simulated renewal payment | ✓ (manual UPI) | Earlier days ✓ |
| 3 | Owner verifies and approves | ✓ | ✓ approve is disabled until "I verified this amount was credited" is ticked |
| 4 | Member sees updated payment and status | ✓ | ✓ Priya's ₹2,500 shows **Paid** with a receipt, "You're all paid up" |
| 5 | Owner records attendance | ✓ | Earlier days ✓ |
| 6 | Member sees the attendance record | ✓ | Earlier days ✓ |
| 7 | Owner assigns a workout plan | ✓ | Earlier days ✓ |
| 8 | Member sees the assigned plan | ✓ | Day 5 ✓ (trainer routines in Workouts) |
| 9 | Owner assigns a nutrition plan | ✓ | Earlier days ✓ |
| 10 | Member sees the assigned nutrition plan | ✓ | ✓ meal planner template list marks "(your trainer's plan)" |

## 3. Browser tests performed this session

**Responsive sweep.** All 31 owner and member screens were loaded at 375 px, 768 px,
1024 px and 1440 px. A script checked each one for horizontal overflow and error states,
and checked console errors.

- Final result: no overflow, no error states and no console errors at any width.
- Light and dark themes were checked visually on the progress, workouts and home screens.

**Fitness features exercised by hand (mobile 375 px, dark):**

- **Body progress.**
  - Edited the 9 Dec entry to 69.5 kg. Goals, current value and history all updated.
  - The date-range select changed the chart (30 days / 3 months / 6 months / all).
- **Fitness overview.** It showed 4-week workouts, training time, volume, gym visits, food-logging days, records and a weekly chart.
- **Active workout.**
  - Quick workout: added Goblet squat from the picker, entered weight and reps, and ticked the set. The rest timer started.
  - Went back to Workouts while the rest timer was running. It stayed visible and kept counting (0:55 → 0:50).
  - Paused the workout. The clock held at 0:31 for 2.5 s and the label read "Paused". After resuming, the clock continued.
  - Notes were saved on blur and survived leaving and reopening the workout.
  - Finishing showed the completed view with the duration (paused time excluded), the set and the notes.
- **Meal planner.** "Fill week from a template" listed five templates with the trainer's plan marked. Choosing the vegan template showed its illustrative note and filled the empty slots.
- **Owner payments.** Approved Priya's under-review payment after ticking the verification box. The member portal (switched to Priya) then showed it as Paid.

## 4. Bugs found and fixed this session

| Severity | Bug | Fix |
| --- | --- | --- |
| High | Exercise library scrolled sideways on phones. The list's implicit grid column grew to the content width once the category badge was added. | `grid-cols-1` (a shrinkable `minmax(0,1fr)` track) in `ExercisesPage.tsx` |
| High | Calories and Body progress scrolled sideways on phones. Screen-reader chart tables use `sr-only`, but tables ignore `width: 1px`. | The `sr-only` class moved to a wrapper `div` in `components/ui/charts.tsx`. This fixes every chart. |
| Medium | Owner Settings → opening hours overflowed at tablet width (4 fixed columns inside a narrow card). | Four columns only from `lg`, with shrinkable time columns. |
| Medium | Saved demo data from an older version would load rows missing new fields (`shouldersCm`, food `category`). | Persistence key bumped to `demo-fitness:v2`. The old key is removed, and non-object rows are skipped. Older readers treat a missing value as empty. |
| Medium | Workout notes typed during a session were lost when leaving the screen. | Notes are saved on blur (`updateSessionNotes`). |
| Medium | The rest timer reset when navigating away from the workout. | The timer state moved to a module-level store, and the bar also shows on the Workouts hub. |
| Low | Illustrative meal templates added up to 15–20% fewer calories than their names said (for example "2,000 kcal" planned ≈ 1,555). | Portions adjusted so all five are within ~2–6% of the stated target. |

Earlier fixes from Day 5 (persistence load order, imperial precision, assistant number
formatting) are listed in `DEVELOPMENT_LOG.md`.

## 5. Unresolved issues and limitations

- **Bundle size.** The main JS chunk is 391 kB (123 kB gzip). Vite warns about it. Pages are already lazy-loaded, and further splitting is a Day 3+ task.
- **What the responsive sweep cannot see.** It checks overflow and error states, not visual quality. Dialogs, drawers and long forms were spot-checked but not exhaustively reviewed at every width.
- **Charts.** Bar charts are fixed height, so the weekly chart on body progress is tall on desktop.
- **The demo assistant.** It is keyword-based. The medical-topic screen is a keyword filter, not a classifier.
- **Workouts.** They cannot be back-dated, and pausing does not block editing sets while paused.
- **Templates.** Filling from a template includes today's empty slots.
- **Food values.** They are illustrative and not from a verified database.
- **Persistence.** Fitness data is persisted only for the four demo members, per browser.

## 6. Needs manual verification by a person

- Real phones (iOS Safari, Android Chrome): safe-area insets, the number keypad on set inputs, and vibration at the end of a rest (`navigator.vibrate` is not supported on iOS).
- The photo picker with real camera images (HEIC on iPhone may not decode in every browser).
- Screen reader passes (NVDA / VoiceOver) on the workout logger and the food picker.
- System theme switching while the app is open.
- Print layout of receipts.

## 7. Environmental limitations

- No real backend, auth, payment gateway, WhatsApp, push or AI provider exists. These flows were verified only as labelled simulations.
- Browser checks ran in one engine (Chromium). Firefox and Safari were not tested.
- The development build used for browser checks shows the demo portal switcher. The production build hides it, which was confirmed when a non-development build was loaded.
