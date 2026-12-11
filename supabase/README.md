# Supabase backend

The database schema, security rules and development seed for Emerald Gym. The app uses it
when `.env.local` sets `VITE_DATA_SOURCE=supabase` (plus the URL and publishable key);
otherwise it runs the in-memory demo. See "Turning the backend on" below.

Design notes and the full blueprint: [`docs/BACKEND_REQUIREMENTS.md`](../docs/BACKEND_REQUIREMENTS.md).

## Files

| Path | What it is |
| --- | --- |
| `migrations/` | Ordered SQL migrations. Run them in filename order, each exactly once. |
| `seed.sql` | **Development only.** Fictional demo gym generated from `src/mocks` (`npm run db:seed:generate`). Refuses to run if the database already has a gym. |
| `starter-library.sql` | The shared exercise library and illustrative food list, without any people. Safe for any project, including production, and safe to run twice. Generated with the seed. |
| `dev/link-test-accounts.sql` | **Development only.** Links test sign-in accounts (`@example.test`) to the seeded owner, trainer and demo members. |
| `tests/` | Local checks that never touch a remote project: `security.mjs` (RLS and business rules) and `app-e2e.mjs` (the app's real-backend services against these migrations). See "Local checks". |

### Migration order

| # | File | Creates |
| --- | --- | --- |
| 01 | `20261211000100_foundation.sql` | `btree_gist`, `private` schema, enums, `currency_code` domain, `updated_at` trigger |
| 02 | `20261211000200_gyms_profiles_settings.sql` | `gyms`, `gym_settings`, `profiles`, role helpers, profile identity guard |
| 03 | `20261211000300_members_plans_memberships.sql` | `trainers`, `members`, `membership_plans`, `memberships`, member helpers, contact + sharing RPCs |
| 04 | `20261211000400_payments.sql` | `payments`, `payment_proofs`, `payment_reviews`, payment RPCs, renewal RPCs |
| 05 | `20261211000500_attendance_trainers_expenses.sql` | `attendance`, `trainer_compensation`, `expenses`, check-in RPC |
| 06 | `20261211000600_templates_assignments.sql` | `workout_templates`, `nutrition_templates`, `template_assignments` |
| 07 | `20261211000700_workouts.sql` | `exercises`, `workout_routines`, `workout_sessions`, `session_exercises`, `session_sets`, finish RPC |
| 08 | `20261211000800_nutrition.sql` | `foods`, `planned_meals`, `planned_meal_items`, `nutrition_log_entries`, `saved_meals`, planner RPCs |
| 09 | `20261211000900_water_targets_profiles.sql` | `water_log_entries`, `nutrition_targets`, `fitness_profiles` |
| 10 | `20261211001000_body_progress.sql` | `body_measurements`, `progress_photos` |
| 11 | `20261211001100_messaging.sql` | `announcements`, `notification_reads`, `automation_rules`, `notification_deliveries` |
| 12 | `20261211001200_assistant.sql` | `assistant_conversations`, `assistant_messages` |
| 13 | `20261211001300_audit_log.sql` | `audit_log` and its triggers |
| 14 | `20261211001400_storage_and_grants.sql` | private storage buckets + policies, deny-by-default privileges |
| 15 | `20261211001500_accounts_and_invites.sql` | `members.app_invited_at`, `claim_member_account()`, `private.create_gym_with_owner()`, simulated delivery records |
| 16 | `20261211001600_member_self_service.sql` | `replace_session_exercises()` (atomic workout save), `update_my_goal()` |
| 17 | `20261211001700_table_privileges.sql` | explicit table grants for signed-in users (new Supabase projects no longer grant tables by default) |
| 18 | `20261211001800_payment_method_defaults.sql` | unset payment methods follow the app's defaults (fixes UPI / bank transfer refused in a new gym) |
| 19 | `20261211001900_automation_kinds.sql` | new enum values `inactive_member` and `daily`. **Run it on its own, before 20**: Postgres cannot use a new enum value in the same transaction that adds it. |
| 20 | `20261212000100_notes_qr_automations.sql` | owner notes move to staff-only `member_notes` (members no longer see them); one-time QR check-in codes (`issue_check_in_token`, `check_in_with_token`); `member_preferences`; `member_notifications` (persistent inbox); `private.run_automations()` with de-duplication keys; `run_automations_now()` |
| 21 | `20261212000200_automation_schedule.sql` | optional: daily 08:00 IST run with pg_cron. Skips itself with a notice where pg_cron is unavailable. |

Requires **PostgreSQL 15 or newer** (new Supabase projects use 17). Check it under
Project Settings > Infrastructure.

## Applying to a new Supabase project (safe order)

Nothing here has been run against a remote project. Use a **new, empty** project, and try
a development project before production.

1. **Back up / confirm it is empty.** These migrations assume an empty `public` schema.
2. **Install nothing globally.** Use the CLI through `npx` from the project folder:

   ```powershell
   npx supabase init
   ```

   Answer "no" to the editor prompts. It creates `supabase/config.toml` and keeps the
   existing `migrations/` and `seed.sql`.
3. **Sign in and link** (the project ref is in the dashboard URL):

   ```powershell
   npx supabase login
   ```

   ```powershell
   npx supabase link --project-ref <your-project-ref>
   ```

   The CLI asks for the database password. Type it at the prompt; never save it in the repo.
4. **Preview, then apply the migrations:**

   ```powershell
   npx supabase db push --dry-run
   ```

   It should list the 18 files above. Then:

   ```powershell
   npx supabase db push
   ```

   `db push` does **not** run `seed.sql` unless you add `--include-seed`.
5. **Development project only: load the demo data.**

   ```powershell
   npx supabase db push --include-seed
   ```

   Skip this step for any project that will hold real customers.
6. **Development project only: create test sign-ins.** In Authentication > Users > Add user,
   create `owner@example.test`, `trainer@example.test` and `member1@example.test` …
   `member4@example.test` with passwords you choose. Then paste
   `dev/link-test-accounts.sql` into the SQL Editor and run it.
7. **Connect the app:** copy `.env.example` to `.env.local` and fill in the Project URL and
   the **publishable** key (Project Settings > API Keys). Never the secret key.
8. **Regenerate the TypeScript types** from the live schema:

   ```powershell
   npx supabase gen types typescript --linked | Out-File -Encoding utf8 src/types/database.ts
   ```

9. **Auth settings** (Authentication > URL Configuration): set the Site URL to where the app
   runs (e.g. `http://localhost:5173` for development) and add `<that URL>/login` and
   `<that URL>/reset-password` to the Redirect URLs. Keep "Confirm email" on
   (Authentication > Providers > Email): accounts are linked to members only by a
   confirmed email.
10. **Check the advisors:** Dashboard > Advisors > Security and Performance should show no
   errors for these tables.

Without the CLI you can paste each migration file into the SQL Editor **in the order
above**, one at a time, then (development only) `seed.sql` (1.6 MB; psql or the CLI is
more reliable for a file that size).

## Turning the backend on

In `.env.local`:

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
VITE_DATA_SOURCE=supabase
```

Restart `npm run dev`. The app now asks everyone to sign in, and every screen reads and
writes the database. Remove `VITE_DATA_SOURCE` (or set it to `demo`) to go back to the demo.

### Accounts and roles

Nobody can give themselves a role. Profiles (role + gym + member) are created only by:

- **The first owner** (once per client project). The owner creates a sign-in on the app's
  "Create your account" screen (or you add the user in Authentication > Users), confirms the
  email, then you run in the SQL Editor:

  ```sql
  select private.create_gym_with_owner('owner@their-gym.example', 'Their Gym Name', 'INR', 'Asia/Kolkata', 'en-IN');
  ```

  This creates the gym, its settings and the owner profile. The app cannot call it.
- **Members.** The owner opens a member's profile and presses "Invite to the app". The
  member signs up with the email on their record, confirms it, and signs in; the database
  (`claim_member_account`) links the account to that member. Archived members keep their
  sign-in but see nothing.
- **Staff and trainers.** The database roles and policies exist (check-ins; assigned
  members' plans, and fitness logs only with the member's consent), but there are no
  screens yet: such accounts see "No access yet". Create their profiles in the SQL Editor.

### What the app does through database functions

Money and membership changes never write tables directly: `record_payment`,
`submit_manual_payment`, `approve_payment` (needs the owner's settlement confirmation),
`reject_payment`, `request_renewal`, `cancel_renewal`, `check_in_member`,
`update_my_contact`, `update_my_goal`, `set_fitness_sharing`, `replace_session_exercises`.
Everything else is plain inserts, updates and deletes that row-level security checks.

Still simulated / switched off with the real backend: online card and wallet payments,
QR check-in, WhatsApp and push delivery (only "simulated" records), live AI answers.

## Local checks

Both scripts run the migrations in an embedded PostgreSQL (PGlite) with stand-ins for
Supabase's auth and storage. They never connect to a remote project.

```powershell
npm install --no-save @electric-sql/pglite
```
```powershell
node supabase/tests/security.mjs .
```
```powershell
node supabase/tests/app-e2e.mjs .
```

`security.mjs` tries privilege escalation, cross-gym and cross-member access, and the
business rules (72 checks). `app-e2e.mjs` runs the app's own services in real-backend mode
against the database as an owner and a member, so every write is checked by the real
policies (44 checks).

## Rules for future changes

- Never edit a migration that has been applied anywhere. Add a new, later-numbered file.
- Every new table: an explicit `grant` to `authenticated` (Supabase no longer grants new
  tables by default), `gym_id` (or `member_id` for member-owned rows), RLS enabled, explicit
  policies, and a composite foreign key that keeps related rows in the same gym.
- Multi-step business changes go in a function that checks the caller's role first,
  `set search_path = ''`, fully qualified names, and an explicit `grant execute` in the
  grants block.
- Keep the seed fictional. Regenerate it with `npm run db:seed:generate` after changing
  `src/mocks`.
