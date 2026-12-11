# Day 3 test report — Supabase backend

Date: 11 December 2026. Everything below was actually run. The live project was tested
after the owner applied the migrations (see "Live project").

## Summary

| Check | Result |
| --- | --- |
| `npm run lint` (oxlint) | Pass, 0 warnings |
| `npx tsc -b` | Pass |
| `npm test` (Vitest) | 9 files, 58 tests pass (18 new for the backend layer) |
| `npm run build` | Pass. Main chunk 464 kB (146 kB gzip); the Supabase library is a separate 219 kB chunk loaded only in backend mode |
| `supabase/tests/security.mjs` | 74 / 74 pass |
| `supabase/tests/app-e2e.mjs` | 44 / 44 pass |
| Browser, backend mode (sign-in screens) | Pass, no console errors |
| Browser, demo mode (regression) | Pass, no console errors |
| Live project: schema check (read-only) | Pass: 38 tables, 15 functions, anonymous access refused |
| Live project: signed-in owner + member workflow (run by the owner) | Pass, after two fixes (migrations 17 and 18) |

## Live project

The owner applied migrations 01–16 through the SQL Editor (no demo seed: the gym was created
with `private.create_gym_with_owner`). Then:

1. **Read-only schema check** (publishable key, signed out): all 38 tables and all 15 RPCs
   exist; signed-out requests get `42501 permission denied` on tables and functions.
2. **Owner sign-in failed: "You do not have permission to do that."** Cause: new Supabase
   projects no longer grant public tables to `authenticated` by default, and migrations
   01–16 relied on that default. Reproduced locally by removing the default grant from the
   test bootstrap. **Fix:** migration 17 grants exactly the table privileges the app needs
   (RLS still filters rows). The test bootstrap now mimics new projects so this is caught.
3. **Members got "This payment method is not available" for UPI and bank transfer.** Cause:
   a gym created by `create_gym_with_owner` has empty settings; the app defaulted the
   methods to on, the database to off. **Fix:** migration 18 makes unset methods follow
   the app's defaults; a method switched off stays off (2 new checks).
4. **Signed-in workflow, run by the owner in their browser** (Claude cannot type passwords
   into the live project): create a plan, add a member, assign with a cash payment and
   receipt, check-in, invite to the app, reload (still signed in, data kept); member signs
   in, sees membership and visit, renews by UPI with a proof image, logs water, weight and
   food; owner approves after confirming settlement; member sees "Paid". **All passed.**
5. Also fixed: the "No access yet" screen told an owner without a gym to "ask your gym to
   invite you"; it now gives owners and members separate advice.

Not yet checked on the live project: password reset email, sign-in on a second device,
trainer consent, the Storage advisor. A gym created without the demo seed has **no starter
exercises or foods** (they only come from `seed.sql`), so workout and food search are
nearly empty there.

## Earlier: the live project had no schema

A read-only probe with the publishable key showed the project is reachable, but the tables
and functions do not exist yet (`PGRST205` for `gyms`, `members`, `profiles`; `PGRST202` for
`request_renewal`). Email sign-in is on, "Confirm email" is on. Applying the migrations is a
remote schema change, so it waits for the owner's approval. Steps: `supabase/README.md`.

Because of this, signed-in tests in a real browser (session restore across reloads, password
reset email, real Storage uploads) have not been run. They are listed under "Manual checks".

## How the backend was tested instead

1. **`supabase/tests/security.mjs` (74 checks).** Runs all 16 migrations and the dev seed in
   an embedded PostgreSQL 17 (PGlite) with stand-ins for Supabase auth and storage, then acts
   as owner, two members, a trainer, a stranger and an anonymous caller. Covers: role and gym
   changes refused, cross-gym and cross-member reads/writes refused, trainers see logs only
   with consent, owners never see private fitness data or photos, payment rules (no
   overpayment, no duplicate claim, approval needs settlement), overlapping memberships,
   duplicate check-in, one active workout, planned meal logged once, storage folder policies,
   invitations and account linking (unconfirmed email refused, archived member refused),
   initial owner setup callable only by an admin, atomic workout save, payment method
   defaults for a new gym.
2. **`supabase/tests/app-e2e.mjs` (44 checks).** Runs the app's own service code (the same
   files the screens use) in backend mode, with its Supabase client replaced by a stand-in
   that turns each request into SQL as the signed-in user with RLS on. Workflows:
   - Owner: create member, assign membership, overlap refused, record cash payment (receipt),
     overpayment refused, check-in, duplicate check-in refused, check-out, expense, assign
     workout plan, invite to the app, save a feature flag.
   - Member: sees only own record, sees the assigned plan, books a renewal, submits a UPI
     claim with proof (private path), second claim refused, cannot approve own payment, logs
     food, plans and logs a meal (second log skipped, database refuses a duplicate), water,
     starts a workout, logs a set, second workout refused (app and database), finishes,
     logs weight, saves a progress photo (signed URL), data comes back after a reload.
   - Owner: sees the claim, approval without settlement refused, approves; cannot see the
     member's diary or photos. Member then sees "paid" and the flag the owner turned off.
   - Invitation: the invited person signs up and is linked; after archiving, they see nothing.
   - API abuse: member making themselves owner, reading another member, inserting a paid
     payment: all refused.
3. **Unit tests** (`src/services/remote/*.test.ts`): row mapping round-trips for every table,
   the diff (insert / changed columns only / delete), saves send `gym_id`, a refused save
   rolls back and reloads, validation errors never reach the database, RPC dry run, and the
   error-message table (no raw database errors shown to users).
4. **Browser** (in-app browser, dev server): backend mode shows the sign-in page for `/member`
   and `/owner/payments` (keeps the `next` page), empty form errors, wrong password gives
   "Email or password is incorrect." from the real Auth server, sign-up and expired reset-link
   pages render, nothing written to localStorage. Demo mode: portal picker, member home with
   values, owner settings feature flag toggle and toast. No console errors in either mode.

## Bugs found and fixed during testing

- The end-to-end test showed `@/lib/supabase` could still be reached when its alias was
  resolved first; the test now replaces the module by its resolved path (test-only fix).
- The Supabase library was in the main bundle for everyone (main chunk 685 kB). It is now
  loaded on demand only in backend mode (`loadSupabase()`), so the main chunk is 464 kB
  (391 kB before Day 3; the rest is the sign-in pages and the sync layer).
- Two lint warnings in the test scripts (unused variable, expression statements) fixed.

## Known limitations (not fixed)

- Members can read the owner's `notes` field on their own member record (column-level
  restriction needs a view or a split table).
- Staff and trainer accounts get "No access yet": policies exist, screens do not.
- Online payments, QR check-in and live AI are refused in backend mode (need server functions).
- After each RPC the app reloads all visible data (simple, but slower for large gyms).
- The session is in sessionStorage: survives a reload, not a closed tab; readable by page
  scripts like any SPA token. Production should move to httpOnly cookies via a server.
- If the payment RPC fails after the proof upload, the uploaded file stays in the private
  bucket (no one but the owner and member can read it).
- `seed.sql` is 1.6 MB; load it with the CLI, not the SQL Editor.

## Manual checks after applying the migrations

1. Owner: sign up, confirm the email, run `private.create_gym_with_owner(...)`, sign in.
2. Reload the page: you stay signed in. Close the tab and reopen: you are asked to sign in.
3. Invite a member (Members > profile > Invite to the app), sign up as that member in a
   private window, confirm, sign in: only their data is visible.
4. As the member: renewal + UPI claim with a screenshot; as the owner: open the proof
   (signed link), approve with the settlement box ticked; the member sees "Paid".
5. Log food, water, a workout and a progress photo; sign in on another browser: they are there.
6. Forgot password: the email link opens the reset page and the new password works.
7. Dashboard > Advisors: no security errors.
