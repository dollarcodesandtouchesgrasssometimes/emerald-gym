-- Emerald Gym 03: trainers, members, membership plans and memberships.

-- Trainers are listed to members (name, specialties, schedule). Salary lives in
-- trainer_compensation (migration 05), which only the owner can read.
create table public.trainers (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  first_name text not null check (length(btrim(first_name)) between 1 and 60),
  last_name text not null default '' check (length(last_name) <= 60),
  specialties text[] not null default '{}',
  bio text not null default '' check (length(bio) <= 2000),
  phone text not null default '' check (length(phone) <= 20),
  email text not null default '' check (length(email) <= 254),
  joined_on date not null default current_date,
  -- TrainerShift[]: { dayOfWeek 0-6, start 'HH:MM', end 'HH:MM' }
  schedule jsonb not null default '[]' check (jsonb_typeof(schedule) = 'array'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, id)
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_code text not null check (length(btrim(member_code)) between 1 and 20),
  first_name text not null check (length(btrim(first_name)) between 1 and 60),
  last_name text not null default '' check (length(last_name) <= 60),
  email text not null default '' check (email = '' or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text not null default '' check (length(phone) <= 20),
  gender public.gender not null default 'undisclosed',
  date_of_birth date check (date_of_birth > '1900-01-01'),
  joined_on date not null default current_date,
  goal public.fitness_goal not null default 'general_fitness',
  trainer_id uuid,
  emergency_contact_name text not null default '' check (length(emergency_contact_name) <= 120),
  emergency_contact_phone text not null default '' check (length(emergency_contact_phone) <= 20),
  -- Owner's notes about the member (not shown in the member app).
  notes text not null default '' check (length(notes) <= 2000),
  -- Member's consent for their assigned trainer to read their fitness logs.
  share_fitness_with_trainer boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, id),
  unique (gym_id, member_code),
  foreign key (gym_id, trainer_id) references public.trainers (gym_id, id) on delete set null (trainer_id)
);
create unique index members_gym_email_key on public.members (gym_id, lower(email)) where email <> '';
create index members_gym_name_idx on public.members (gym_id, last_name, first_name);
create index members_trainer_idx on public.members (trainer_id) where trainer_id is not null;

alter table public.profiles
  add constraint profiles_member_fk foreign key (gym_id, member_id) references public.members (gym_id, id) on delete restrict,
  add constraint profiles_trainer_fk foreign key (gym_id, trainer_id) references public.trainers (gym_id, id) on delete restrict;

create table public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  duration_months smallint not null check (duration_months between 1 and 60),
  price_minor bigint not null check (price_minor >= 0),
  currency public.currency_code not null,
  discount_percent numeric(5, 2) not null default 0 check (discount_percent between 0 and 100),
  description text not null default '' check (length(description) <= 1000),
  benefits text[] not null default '{}',
  -- Inactive plans keep existing memberships valid but cannot be sold.
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, id)
);
create unique index membership_plans_gym_name_key on public.membership_plans (gym_id, lower(name));

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null,
  plan_id uuid not null,
  start_date date not null,
  -- Last valid day (inclusive).
  end_date date not null,
  -- Agreed price for this term after any discount: what the member owes.
  price_minor bigint not null check (price_minor >= 0),
  currency public.currency_code not null,
  kind public.membership_kind not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  unique (gym_id, id),
  unique (gym_id, member_id, id),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade,
  foreign key (gym_id, plan_id) references public.membership_plans (gym_id, id) on delete restrict,
  -- A member can never hold two terms that cover the same day.
  constraint memberships_no_overlap exclude using gist (member_id with =, daterange(start_date, end_date, '[]') with &&)
);
create index memberships_member_idx on public.memberships (member_id, start_date desc);
create index memberships_gym_end_idx on public.memberships (gym_id, end_date);

create trigger trainers_updated_at before update on public.trainers for each row execute function private.set_updated_at();
create trigger members_updated_at before update on public.members for each row execute function private.set_updated_at();
create trigger membership_plans_updated_at before update on public.membership_plans for each row execute function private.set_updated_at();
create trigger memberships_updated_at before update on public.memberships for each row execute function private.set_updated_at();

-- --- Member / trainer helpers ----------------------------------------------------------------

-- The caller's member id, or null when they are not a member or their member record is
-- archived (archived members keep their history but lose access).
create function private.auth_member_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.member_id
  from public.profiles p
  join public.members m on m.id = p.member_id and m.gym_id = p.gym_id
  where p.id = auth.uid() and p.role = 'member' and m.archived_at is null
$$;

create function private.auth_trainer_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select p.trainer_id from public.profiles p where p.id = auth.uid() and p.role = 'trainer' $$;

-- True when the caller is the member's assigned trainer AND the member has opted in.
create function private.trainer_can_view(target_member uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.members m on m.trainer_id = p.trainer_id and m.gym_id = p.gym_id
    where p.id = auth.uid() and p.role = 'trainer'
      and m.id = target_member and m.share_fitness_with_trainer and m.archived_at is null
  )
$$;

revoke all on function private.auth_member_id(), private.auth_trainer_id(), private.trainer_can_view(uuid) from public;
grant execute on function private.auth_member_id(), private.auth_trainer_id(), private.trainer_can_view(uuid) to authenticated, service_role;

-- --- RLS --------------------------------------------------------------------------------------

alter table public.trainers enable row level security;
alter table public.members enable row level security;
alter table public.membership_plans enable row level security;
alter table public.memberships enable row level security;

create policy "gym users read trainers" on public.trainers
  for select to authenticated using (gym_id = (select private.auth_gym_id()));
create policy "owner manages trainers" on public.trainers
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));

create policy "staff read members" on public.members
  for select to authenticated using (gym_id = (select private.auth_gym_id()) and (select private.is_staff()));
create policy "member reads self" on public.members
  for select to authenticated using (id = (select private.auth_member_id()));
create policy "trainer reads assigned members" on public.members
  for select to authenticated using (trainer_id = (select private.auth_trainer_id()) and gym_id = (select private.auth_gym_id()));
create policy "staff add members" on public.members
  for insert to authenticated with check (gym_id = (select private.auth_gym_id()) and (select private.is_staff()));
create policy "staff update members" on public.members
  for update to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_staff()))
  with check (gym_id = (select private.auth_gym_id()));
-- No delete policy: members are archived, never deleted from the app.
-- Members change their own contact details through public.update_my_contact().

create policy "gym users read plans" on public.membership_plans
  for select to authenticated
  using (gym_id = (select private.auth_gym_id()) and (is_active or (select private.is_staff())));
create policy "owner manages plans" on public.membership_plans
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));

create policy "staff read memberships" on public.memberships
  for select to authenticated using (gym_id = (select private.auth_gym_id()) and (select private.is_staff()));
create policy "member reads own memberships" on public.memberships
  for select to authenticated using (member_id = (select private.auth_member_id()));
create policy "owner manages memberships" on public.memberships
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));
-- Members book and cancel renewals through public.request_renewal() / cancel_renewal() (migration 04).

-- --- Member self-service RPCs -------------------------------------------------------------

create function public.update_my_contact(
  p_email text, p_phone text, p_emergency_name text, p_emergency_phone text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_member uuid := private.auth_member_id();
begin
  if v_member is null then
    raise exception 'Only members can update their contact details.' using errcode = '42501';
  end if;
  update public.members
     set email = lower(btrim(coalesce(p_email, ''))),
         phone = btrim(coalesce(p_phone, '')),
         emergency_contact_name = btrim(coalesce(p_emergency_name, '')),
         emergency_contact_phone = btrim(coalesce(p_emergency_phone, ''))
   where id = v_member;
end;
$$;

-- Price after the plan's standard discount, rounded like domain/payments.ts applyDiscount.
create function private.effective_price(p_price_minor bigint, p_discount numeric) returns bigint
language sql immutable set search_path = ''
as $$ select round(p_price_minor * (1 - p_discount / 100))::bigint $$;

-- --- Trainer sharing is the member's decision ---------------------------------------------
-- Only the member can turn sharing on (through set_fitness_sharing). Staff cannot set it,
-- and a change of trainer switches it off, so consent is always for the current trainer.
create function private.guard_fitness_sharing() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(auth.role(), '') = 'authenticated' then
      new.share_fitness_with_trainer := false;
    end if;
    return new;
  end if;
  if new.trainer_id is distinct from old.trainer_id then
    new.share_fitness_with_trainer := false;
  elsif new.share_fitness_with_trainer and not old.share_fitness_with_trainer
        and coalesce(auth.role(), '') = 'authenticated'
        and private.auth_member_id() is distinct from new.id then
    raise exception 'Only the member can choose to share their fitness data with a trainer.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger members_guard_fitness_sharing before insert or update on public.members
  for each row execute function private.guard_fitness_sharing();

create function public.set_fitness_sharing(p_share boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_member uuid := private.auth_member_id();
begin
  if v_member is null then
    raise exception 'Only members can change fitness sharing.' using errcode = '42501';
  end if;
  update public.members set share_fitness_with_trainer = coalesce(p_share, false) where id = v_member;
end;
$$;
