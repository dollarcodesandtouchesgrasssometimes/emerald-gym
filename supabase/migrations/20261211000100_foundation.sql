-- Emerald Gym 01: foundation. Extensions, the private helper schema, shared enums and triggers.
--
-- Conventions used by every later migration:
--   * uuid primary keys (gen_random_uuid), created_at / updated_at timestamptz.
--   * Money = <name>_minor bigint (integer minor units, e.g. paise) + currency char(3) (ISO 4217).
--   * Calendar dates are `date`; moments are `timestamptz`.
--   * Every gym-owned row has gym_id. Child rows reference parents with composite keys that
--     include gym_id (or member_id), so a row can never point at another gym's record.
--   * RLS is enabled on every table in `public`. Writes that need several steps or business
--     rules go through SECURITY DEFINER functions (RPCs) that run in one transaction.

create extension if not exists btree_gist with schema extensions;

-- Helpers used inside policies live in `private`, which the API does not expose.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- --- Enums (mirror the unions in src/types) -------------------------------------------

create type public.app_role as enum ('owner', 'staff', 'trainer', 'member');

create type public.gender as enum ('female', 'male', 'other', 'undisclosed');
create type public.fitness_goal as enum ('lose_weight', 'build_muscle', 'improve_endurance', 'general_fitness');
create type public.membership_kind as enum ('new', 'renewal');

create type public.payment_method as enum ('cash', 'upi', 'bank_transfer', 'card', 'wallet');
create type public.payment_channel as enum ('cash', 'manual_transfer', 'gateway');
create type public.payment_status as enum ('pending', 'under_review', 'paid', 'rejected', 'failed');
create type public.payment_recorder as enum ('owner', 'member', 'gateway');
create type public.review_decision as enum ('approved', 'rejected');

create type public.check_in_method as enum ('manual', 'qr');
create type public.expense_category as enum ('rent', 'salaries', 'utilities', 'equipment', 'maintenance', 'marketing', 'other');

create type public.announcement_audience as enum ('all', 'active_members', 'expiring_members', 'trainers');
create type public.announcement_status as enum ('draft', 'published');
create type public.notification_channel as enum ('in_app', 'push', 'whatsapp');
create type public.automation_kind as enum ('membership_expiry', 'overdue_payment', 'welcome', 'periodic_report');
create type public.report_frequency as enum ('weekly', 'monthly');
create type public.delivery_status as enum ('simulated', 'not_connected', 'disabled', 'queued', 'sent', 'failed');
create type public.delivery_source as enum ('announcement', 'automation');

create type public.muscle_group as enum ('chest', 'back', 'shoulders', 'biceps', 'triceps', 'legs', 'glutes', 'core', 'full_body', 'cardio', 'mobility');
create type public.equipment as enum ('barbell', 'dumbbell', 'machine', 'cable', 'kettlebell', 'bodyweight', 'band', 'cardio_machine');
create type public.difficulty as enum ('beginner', 'intermediate', 'advanced');
create type public.exercise_tracking as enum ('weight_reps', 'reps', 'duration');
create type public.routine_source as enum ('member', 'trainer', 'program');
create type public.template_kind as enum ('workout', 'nutrition');

create type public.meal_type as enum ('breakfast', 'lunch', 'snack', 'dinner');
create type public.diet_type as enum ('vegan', 'vegetarian', 'eggetarian', 'non_vegetarian');
create type public.diet_preference as enum ('any', 'vegan', 'vegetarian', 'eggetarian', 'non_vegetarian');
create type public.food_category as enum ('grains', 'pulses', 'dairy', 'eggs_meat_fish', 'protein', 'vegetables', 'fruits', 'nuts_seeds', 'meals', 'snacks', 'beverages', 'other');
create type public.cuisine as enum ('indian', 'international');
create type public.food_source as enum ('starter', 'licensed', 'gym', 'custom');
create type public.planned_source as enum ('member', 'trainer');
create type public.target_source as enum ('member', 'trainer', 'calculator');
create type public.activity_level as enum ('sedentary', 'light', 'moderate', 'active', 'very_active');
create type public.photo_pose as enum ('front', 'side', 'back');
create type public.assistant_role as enum ('user', 'assistant');

-- --- Shared trigger functions -----------------------------------------------------------

create function private.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Money columns are ISO 4217 codes in upper case.
create domain public.currency_code as char(3) check (value ~ '^[A-Z]{3}$');
