# Backend requirements: Day 3 blueprint (Supabase / PostgreSQL)

This is the plan for replacing the in-memory mock services with a real backend. The front
end already talks to data **only** through `src/services/*`, with types in `src/types/*`
and pure business rules in `src/domain/*`. The goal for Day 3 is to swap each service's
body for Supabase calls while keeping its function signature, so pages do not change.

> Everything in the app today is a frontend prototype. Sign-in, permissions, payment
> settlement, QR validation, AI answers, WhatsApp/push delivery and automations are
> simulated. **Real access control must be enforced by the database (row-level security)
> and server code, never by frontend routing, the demo portal switcher or feature flags.**

## Status: Day 3 (app wired to Supabase; 18 migrations applied to the live project)

The app's services run on this schema when `VITE_DATA_SOURCE=supabase` (sign-in, all gym and
fitness modules, private storage). Test results: [`DAY_3_TEST_REPORT.md`](DAY_3_TEST_REPORT.md).

The schema in this document now exists as 18 migrations in [`supabase/migrations`](../supabase/migrations)
(see [`supabase/README.md`](../supabase/README.md)). Where the built schema differs from the
plan below, the migrations win:

| Plan below | Built | Why |
| --- | --- | --- |
| `members.user_id` | `profiles.member_id` / `profiles.trainer_id` | One table maps a sign-in to a role, gym and member, so access rules read one place. |
| Trainer salary on `trainers` | Separate `trainer_compensation` (owner only) | Members can read the trainer directory; salary must stay private. |
| `session_sets` with `exercise_id` | `session_exercises` + `session_sets` | Keeps exercise order and rest per exercise, as `WorkoutSession` does. |
| `nutrition_log`, `water_log`, `planned_items` | `nutrition_log_entries`, `water_log_entries`, `planned_meal_items` | Clearer names. |
| Assignment `template_id` | `workout_template_id` / `nutrition_template_id` | Real foreign keys instead of one untyped id. |
| `gym_settings` columns | `settings` + `feature_flags` jsonb | Maps 1:1 onto `BusinessSettings`; locale, currency and time zone are columns on `gyms`. |
| Members insert their own QR check-in | No member check-in yet | QR needs signed tokens checked by an Edge Function (§5). |
| Gateway payments | No client path | Paid only from a verified provider webhook (§8). |
| `exercise-media`, `brand-assets` buckets | Not created | Added when licensed media / logo upload exist. |
| Trainer sees shared data | Never progress photos | Photos stay member-only. |

Not yet done in stage 1: services still use the mocks, no sign-in UI, no Edge Functions.

## 1. Roles and authentication

| Role | Who | Can do |
| --- | --- | --- |
| `owner` | Gym owner / admin | Everything for their gym: members, plans, payments, staff, settings, templates. |
| `staff` (later) | Front desk | Members, attendance, record cash payments. No settings, no expenses. |
| `trainer` | Trainer | Read assigned members' fitness data (only if the member allows it); create and assign templates. |
| `member` | Gym member | Only their own records; read their gym's plans, announcements, exercise and food libraries. |

- Supabase Auth (email OTP or phone OTP for members; email + password with MFA for owners).
- A `profiles` table links `auth.users.id` to a role and a `gym_id`. Role comes from the
  database, never from the client.
- Every gym-owned table has `gym_id` (multi-tenant from day one, because this is a
  white-label product).
- Member accounts link to `members.user_id` (nullable until the member accepts an invite).

## 2. Entities and relationships

Column lists mirror the TypeScript types named in brackets. Money is always
`amount_minor bigint` + `currency char(3)`. Calendar dates are `date`; moments are
`timestamptz`. All tables: `id uuid pk default gen_random_uuid()`, `created_at`, `updated_at`.

### Gym operations ([`types/gym.ts`](../src/types/gym.ts))

| Table | Key columns | Relationships |
| --- | --- | --- |
| `gyms` | name, brand settings, locale, currency, time_zone, week_starts_on | 1 → many of everything |
| `gym_settings` | payments (enabled methods, UPI id, bank details), check-in rules, opening hours (jsonb), feature flags (jsonb) | 1 : 1 gym |
| `members` [Member] | first/last name, email, phone, gender, date_of_birth, goal, trainer_id, emergency contact, notes, archived_at, member_code, user_id | gym; trainer (nullable) |
| `membership_plans` [MembershipPlan] | name, duration_months, price, discount_percent, is_active | gym |
| `memberships` [Membership] | member_id, plan_id, start_date, end_date, price, kind (new/renewal) | member; plan |
| `payments` [Payment] | member_id, membership_id, amount, method, channel, status, paid_at, receipt_number, transaction_reference, recorded_by, notes, is_simulation | membership; member |
| `payment_proofs` [PaymentProof] | payment_id, storage_path, file_name, claimed_reference, uploaded_at | 1 : 1 payment |
| `payment_reviews` [PaymentReview] | payment_id, decision, reviewed_by, reviewed_at, settlement_verified, reason | 1 : 1 payment |
| `attendance` [AttendanceRecord] | member_id, check_in_at, check_out_at, method (manual/qr), recorded_by | member |
| `trainers` [Trainer] | name, phone, specialties, shifts (jsonb or `trainer_shifts` table), user_id | gym |
| `expenses` [Expense] | category, amount, spent_on, vendor, notes | gym |
| `announcements` [Announcement] | title, body, audience, channels, pinned, published_at, expires_at | gym |
| `notification_reads` | member_id, notification_id, read_at | member inbox state |
| `automation_rules` [AutomationRule] | kind, enabled, days_before, channels, template text | gym |
| `notification_deliveries` [NotificationDelivery] | rule_id / announcement_id, member_id, channel, status, provider_message_id, sent_at, error | audit trail |

### Fitness ([`types/fitness.ts`](../src/types/fitness.ts))

| Table | Key columns | Relationships |
| --- | --- | --- |
| `exercises` [Exercise] | name, primary_muscle, secondary_muscles text[], equipment, difficulty, tracking, instructions, steps text[], media_path (null until licensed media exists), gym_id **nullable** (null = global library) | |
| `workout_templates` [WorkoutTemplate] | name, description, level, days (jsonb) | gym |
| `nutrition_templates` [NutritionTemplate] | name, description, calories, macros, meals (jsonb with food portions) | gym |
| `template_assignments` [TemplateAssignment] | member_id, kind, template_id, trainer_id, assigned_at; unique (member_id, kind) | member; template |
| `workout_routines` [WorkoutRoutine] | member_id, name, description, source (member/trainer/program), trainer_id, program_id, scheduled_days smallint[], exercises (jsonb) | member |
| `workout_sessions` [WorkoutSession] | member_id, routine_id, name, started_at, completed_at, paused_ms, paused_at, notes | member; routine |
| `session_sets` | session_id, position, exercise_id, set_index, weight_kg, reps, duration_minutes, completed | session (normalised so records/history can be queried) |
| `foods` [Food] | name, cuisine, category, serving_size, serving_grams, calories, macros, diet, source (starter/licensed/custom), created_by_member_id | gym or member |
| `nutrition_log` [NutritionLogEntry] | member_id, date, meal, food_id, servings, planned_item_id **unique when not null**, logged_at | member; food |
| `saved_meals` [SavedMeal] | member_id, name, items (jsonb) | member |
| `planned_meals` + `planned_items` [PlannedMeal, PlannedItem] | member_id, date, meal, name, source; item food_id, servings | member |
| `water_log` [WaterLogEntry] | member_id, date, millilitres, logged_at | member |
| `nutrition_targets` [NutritionTargets] | member_id, calories, macros, source, updated_at | 1 : 1 member |
| `fitness_profiles` [FitnessProfile] | member_id, height_cm, sex_for_bmr, activity, diet, goal weight/body fat/waist, water_goal_ml | 1 : 1 member |
| `body_measurements` [BodyMeasurement] | member_id, measured_on (unique per member), weight_kg, body_fat_percent, waist/chest/hips/arm/thigh/shoulders_cm | member |
| `progress_photos` [ProgressPhoto] | member_id, taken_on, pose, storage_path, note | member (private storage, see §6) |
| `assistant_conversations` / `assistant_messages` | member_id, title; role, text, created_at, provider, is_demo | member |

## 3. Data ownership and row-level security

Enable RLS on **every** table. Helper SQL functions: `auth_gym_id()`, `auth_role()`,
`auth_member_id()`.

- **Owner/staff**: `gym_id = auth_gym_id()` and the role allows the action.
- **Member**: rows where `member_id = auth_member_id()`. Read-only access to their gym's
  `membership_plans` (active), `announcements` (audience matches), `exercises`
  (global + gym), `foods` (starter + gym + own custom), `workout_templates` and
  `nutrition_templates` (read).
- **Trainer**: read fitness tables only for members where `members.trainer_id = auth trainer`
  **and** the member has consented (add `members.share_fitness_with_trainer boolean`).
- Members can never write `payments.status`, `payment_reviews`, `memberships`,
  `attendance` (except a validated QR check-in through a server function), or another
  member's anything.
- Trainer-assigned routines: members may change only `scheduled_days` (enforce with a
  column-level policy or an RPC).
- Archived members: keep the data, block sign-in, and hide them from active lists.

## 4. Business rules to move server-side

These live today in `src/domain/*` and `src/services/*` and are unit-tested
(`npm test`). Keep the TypeScript versions for instant UI feedback, and enforce the same
rules in Postgres functions / Edge Functions:

- **Membership status** (`domain/membership.ts`): upcoming / active / expiring (≤ 7 days) /
  expired; days remaining include today.
- **Renewal** (`services/member-portal.ts` `requestRenewal`): starts the day after the
  latest term; a booked but unpaid renewal can be changed or cancelled; a paid one cannot.
  No overlapping terms (`assignMembership`). Use an exclusion constraint on
  `daterange(start_date, end_date, '[]')` per member.
- **Payments** (`domain/payments.ts`, `services/payments.ts`):
  - Only `paid` counts as received. `under_review` and `pending` are still owed.
  - `under_review → paid` only by an owner, only with `settlement_verified = true`, and only
    if it does not collect more than is due. `under_review → rejected` needs a reason.
  - One payment under review per membership; transaction references are unique (except
    rejected ones).
  - Receipt numbers are sequential per gym (use a sequence; assign inside the approval
    transaction).
- **Attendance**: no double check-in; manual check-in requires an active membership;
  QR check-in rules come from settings.
- **Nutrition**: diary and water only for today or earlier; planned items log once
  (`unique (planned_item_id)`); targets 1,200–5,000 kcal with macros within 15%.
- **Workouts**: one active session per member (`unique (member_id) where completed_at is null`);
  finishing requires at least one completed set and drops unticked sets; records are derived
  from `session_sets`, not stored.
- **Body measurements**: one entry per member per date (upsert).

## 5. Attendance and QR

The current QR flow (`validateDemoQr`) is a simulation. Production needs signed, short-lived
member tokens (for example an HMAC of member id + expiry, rotated every 30–60 s) validated
by an Edge Function, plus rate limiting and an audit log.

## 6. File storage

| Bucket | Contents | Access |
| --- | --- | --- |
| `payment-proofs` (private) | Member screenshots | Member uploads own; owner/staff read. Signed URLs, 2 MB limit, image types only. |
| `progress-photos` (private) | Progress photos | **Member only.** No trainer or owner access unless the member explicitly shares. Signed URLs with short expiry. Consider client-side encryption. Allow full delete. |
| `exercise-media` (public or signed) | Licensed exercise images/videos | Read for all members of the gym. Only add licensed media. |
| `brand-assets` (public) | Logos, icons per gym | Owner writes. |

Strip EXIF location data from uploaded images server-side.

## 7. Sensitive data handling

- Treat health data (weight, measurements, body fat, photos, food logs) as sensitive
  personal data: minimum access, explicit consent for trainer sharing, export and delete
  on request (DPDP Act in India; GDPR if serving the EU).
- Never store card numbers; gateway tokens stay with the provider.
- No secrets in the frontend or in `VITE_*` variables. Service-role keys only in Edge
  Functions.
- Remove the demo localStorage persistence (`services/mock-db.ts`, demo fitness section)
  once Supabase is connected. Keep only theme and unit preferences in localStorage.
- Audit log table for owner actions on payments, memberships and member records.

## 8. External integrations (all simulated today)

| Integration | Purpose | Notes |
| --- | --- | --- |
| Payment gateway (Razorpay / Stripe / Cashfree) | Online renewals | Create orders in an Edge Function; mark paid **only** from a verified webhook. |
| WhatsApp Business API (Meta Cloud API or a BSP) | Reminders, receipts | Pre-approved templates, opt-in records, per-message cost. |
| Push notifications (FCM / APNs via Capacitor) | Reminders | Device token table; opt-in. |
| Scheduler (Supabase cron / pg_cron) | Automations (expiry, overdue) | Write to `notification_deliveries`; idempotent per member per day. |
| AI provider | Fitness assistant | Implement `AssistantProvider` (`services/assistant-provider.ts`) **server-side**; keep `screenQuestion()` before every call; log usage; per-member rate limits; feature flag off by default. |
| Food database (licensed dataset or API) | Replace the illustrative starter foods | Store source and licence per food; cache results. |

## 9. Mock services to replace

| Service file | Replace with |
| --- | --- |
| `mock-db.ts`, `mock-latency.ts` | Supabase client (`lib/supabase.ts`); delete these files at the end. |
| `members.ts`, `memberships.ts`, `payments.ts`, `attendance.ts`, `expenses.ts`, `staff.ts`, `messaging.ts` | Table queries + RPCs for multi-step rules (approve payment, assign membership, check in). |
| `dashboard.ts`, `analytics.ts` | SQL views / RPCs that aggregate on the server. |
| `member-portal.ts`, `member-profile.ts` | Member-scoped queries (RLS does the filtering; keep `memberId` params during the transition). |
| `nutrition.ts`, `workouts.ts`, `body-progress.ts`, `fitness.ts` | Table queries; `finishSession`, `logPlannedMeals`, `applyTrainerPlan` as RPCs (transactions). |
| `assistant.ts`, `assistant-demo.ts` | Server `AssistantProvider`; keep the demo provider for when the flag is off. |
| `store/settings.ts` | `gym_settings` row (cache in the store). |
| `features/demo-portal` | Real sign-in; `useCurrentMemberId()` reads the session instead. |

## 10. Recommended implementation sequence

1. Supabase project, schema migrations for `gyms`, `profiles`, `members`, plans,
   memberships; RLS helpers; seed script built from `src/mocks`.
2. Auth (owner first), replace the demo switcher, `useCurrentMemberId()` from the session.
3. Members, plans, memberships services + owner screens.
4. Payments: manual review flow (RPC for approval with receipt sequence), proof storage.
5. Attendance (manual), then member sign-in and member portal read paths.
6. Fitness tables and services (workouts, nutrition, water, body progress), storage for photos.
7. Announcements, inbox, settings, analytics views.
8. Integrations one at a time behind flags: gateway (webhooks), scheduler + WhatsApp/push,
   QR tokens, AI assistant.
9. Delete mock services and demo persistence; add integration tests against a local
   Supabase (`supabase start`).

## 11. Operating costs and dependencies (estimates; check current pricing)

| Item | Cost driver |
| --- | --- |
| Supabase | Free tier for development; Pro plan per project for production; storage and egress for photos. |
| Cloudflare Pages | Free tier is usually enough for the static app. |
| Payment gateway | Per-transaction fee (typically ~2% in India for cards/UPI on standard plans). |
| WhatsApp Business API | Per-conversation/message charges plus BSP fees. |
| Push (FCM) | Free; APNs needs an Apple Developer account (annual fee). |
| AI provider | Per-token usage; needs rate limits and a monthly cap per gym. |
| Food database licence | Varies; some datasets are free with attribution, commercial APIs charge per call. |
| Exercise media | Licensed library or own production. |
| Capacitor app stores | Apple and Google developer accounts. |
