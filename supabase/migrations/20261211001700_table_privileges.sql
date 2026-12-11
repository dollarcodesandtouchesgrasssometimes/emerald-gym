-- Explicit table privileges for signed-in users.
--
-- Migrations 01–16 relied on Supabase's old default of granting every new public table to
-- `authenticated`. Newer Supabase projects no longer do that (the Data API exposes nothing
-- by default), so signed-in users got "permission denied" on every table. This migration
-- grants exactly what the app needs. Row-level security still decides which rows.
-- Safe to run more than once, and safe on projects that still had the old default.

-- Read access: every app table (RLS filters rows).
grant select on
  public.announcements, public.assistant_conversations, public.assistant_messages,
  public.attendance, public.audit_log, public.automation_rules, public.body_measurements,
  public.exercises, public.expenses, public.fitness_profiles, public.foods,
  public.gym_settings, public.gyms, public.members, public.membership_plans,
  public.memberships, public.notification_deliveries, public.notification_reads,
  public.nutrition_log_entries, public.nutrition_targets, public.nutrition_templates,
  public.payment_proofs, public.payment_reviews, public.payments, public.planned_meal_items,
  public.planned_meals, public.profiles, public.progress_photos, public.saved_meals,
  public.session_exercises, public.session_sets, public.template_assignments,
  public.trainer_compensation, public.trainers, public.water_log_entries,
  public.workout_routines, public.workout_sessions, public.workout_templates
to authenticated;

-- Write access where RLS policies allow writes.
grant insert, update, delete on
  public.announcements, public.assistant_conversations, public.assistant_messages,
  public.automation_rules, public.body_measurements, public.exercises, public.expenses,
  public.fitness_profiles, public.foods, public.gym_settings, public.members,
  public.membership_plans, public.memberships, public.notification_reads,
  public.nutrition_log_entries, public.nutrition_targets, public.nutrition_templates,
  public.planned_meal_items, public.planned_meals, public.progress_photos,
  public.saved_meals, public.session_exercises, public.session_sets,
  public.template_assignments, public.trainer_compensation, public.trainers,
  public.water_log_entries, public.workout_routines, public.workout_sessions,
  public.workout_templates
to authenticated;

-- Restricted tables (same limits as migrations 02, 04, 05, 11, 13 and 15):
--   gyms, profiles: only the listed columns can change; rows come from admin functions.
--   payments, payment_proofs, payment_reviews: read only; changes go through the RPCs.
--   attendance: no insert (check_in_member does it); check-out and corrections allowed.
--   notification_deliveries: insert only (simulated delivery records).
--   audit_log: read only; written by triggers.
grant update (name, legal_name, locale, currency, time_zone, week_starts_on, receipt_prefix) on public.gyms to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant update, delete on public.attendance to authenticated;
grant insert on public.notification_deliveries to authenticated;

-- The server-side role (dashboard, Edge Functions) keeps full access; it bypasses RLS.
grant all on all tables in schema public to service_role;
