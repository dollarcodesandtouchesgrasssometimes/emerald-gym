-- Emerald Gym 02: gyms, settings, profiles (auth user -> role + gym) and the RLS helpers.

create table public.gyms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  legal_name text not null default '',
  locale text not null default 'en-IN',
  currency public.currency_code not null default 'INR',
  time_zone text not null default 'Asia/Kolkata',
  week_starts_on smallint not null default 1 check (week_starts_on between 0 and 6),
  receipt_prefix text not null default 'EG-R-' check (length(receipt_prefix) <= 12),
  -- Next receipt number. Only private.next_receipt_number() advances it (row lock = no gaps or repeats).
  next_receipt_number integer not null default 1 check (next_receipt_number > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Everything the owner edits on the Settings screen (BusinessSettings in config/business.ts).
-- Kept as jsonb so it maps 1:1 onto the frontend store. Nothing secret belongs here:
-- members can read it (they need the UPI id and opening hours).
create table public.gym_settings (
  gym_id uuid primary key references public.gyms (id) on delete cascade,
  settings jsonb not null default '{}' check (jsonb_typeof(settings) = 'object'),
  feature_flags jsonb not null default '{}' check (jsonb_typeof(feature_flags) = 'object'),
  updated_at timestamptz not null default now()
);

-- One row per signed-in person. The role and gym come from here, never from the client.
-- member_id / trainer_id foreign keys are added once those tables exist (migration 03).
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  gym_id uuid not null references public.gyms (id) on delete restrict,
  role public.app_role not null,
  member_id uuid unique,
  trainer_id uuid unique,
  display_name text not null default '' check (length(display_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_member_link check ((role = 'member') = (member_id is not null)),
  constraint profiles_trainer_link check (role <> 'trainer' or trainer_id is not null)
);
create index profiles_gym_idx on public.profiles (gym_id);

create trigger gyms_updated_at before update on public.gyms for each row execute function private.set_updated_at();
create trigger gym_settings_updated_at before update on public.gym_settings for each row execute function private.set_updated_at();
create trigger profiles_updated_at before update on public.profiles for each row execute function private.set_updated_at();

-- --- RLS helpers --------------------------------------------------------------------------
-- SECURITY DEFINER so they can read `profiles` without going through its own policies
-- (no recursive RLS). Each one only answers questions about the CALLER (auth.uid()),
-- takes no arguments that could be abused, pins search_path, and is not exposed by the API.
-- Policies call them as `(select private.fn())` so Postgres evaluates them once per query.

create function private.auth_gym_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select p.gym_id from public.profiles p where p.id = auth.uid() $$;

create function private.auth_role() returns public.app_role
language sql stable security definer set search_path = ''
as $$ select p.role from public.profiles p where p.id = auth.uid() $$;

create function private.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select p.role = 'owner' from public.profiles p where p.id = auth.uid()), false) $$;

-- Owner or front-desk staff.
create function private.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select p.role in ('owner', 'staff') from public.profiles p where p.id = auth.uid()), false) $$;

revoke all on function private.auth_gym_id(), private.auth_role(), private.is_owner(), private.is_staff() from public;
grant execute on function private.auth_gym_id(), private.auth_role(), private.is_owner(), private.is_staff() to authenticated, service_role;

-- --- Identity fields cannot be changed by signed-in users --------------------------------
-- Column privileges already limit updates to display_name; this trigger is the second lock,
-- so a future grant mistake still cannot let someone promote themselves or change gym.
create function private.guard_profile_identity() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon')
     and (new.id, new.gym_id, new.role, new.member_id, new.trainer_id)
         is distinct from (old.id, old.gym_id, old.role, old.member_id, old.trainer_id) then
    raise exception 'Role, gym and account links can only be changed by an administrator.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger profiles_guard_identity before update on public.profiles
  for each row execute function private.guard_profile_identity();

-- --- RLS --------------------------------------------------------------------------------------

alter table public.gyms enable row level security;
alter table public.gym_settings enable row level security;
alter table public.profiles enable row level security;

create policy "gym users read their gym" on public.gyms
  for select to authenticated using (id = (select private.auth_gym_id()));
create policy "owner updates their gym" on public.gyms
  for update to authenticated
  using (id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (id = (select private.auth_gym_id()));
-- The receipt counter is advanced only by private.next_receipt_number(). (A column REVOKE
-- does nothing while the table-level grant exists, so grant the editable columns instead.)
revoke insert, update, delete on public.gyms from authenticated, anon;
grant update (name, legal_name, locale, currency, time_zone, week_starts_on, receipt_prefix) on public.gyms to authenticated;

create policy "gym users read settings" on public.gym_settings
  for select to authenticated using (gym_id = (select private.auth_gym_id()));
create policy "owner updates settings" on public.gym_settings
  for update to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()));

create policy "read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "owner reads gym profiles" on public.profiles
  for select to authenticated using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));
create policy "update own display name" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Profiles are created by an administrator (SQL editor, an invite Edge Function or the dev
-- link script), never by the client. Only display_name is writable from the app.
revoke insert, update, delete on public.profiles from authenticated, anon;
grant update (display_name) on public.profiles to authenticated;
