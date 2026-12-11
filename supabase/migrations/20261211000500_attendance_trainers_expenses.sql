-- Emerald Gym 05: attendance, trainer pay and expenses.

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null,
  check_in_at timestamptz not null default now(),
  check_out_at timestamptz,
  method public.check_in_method not null,
  recorded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade,
  check (check_out_at is null or check_out_at >= check_in_at)
);
-- No double check-in: at most one open visit per member.
create unique index attendance_one_open_visit on public.attendance (member_id) where check_out_at is null;
create index attendance_member_idx on public.attendance (member_id, check_in_at desc);
create index attendance_gym_day_idx on public.attendance (gym_id, check_in_at desc);

-- Salary is owner-only, so it is kept apart from the trainer directory members can read.
create table public.trainer_compensation (
  trainer_id uuid primary key,
  gym_id uuid not null,
  monthly_salary_minor bigint not null check (monthly_salary_minor >= 0),
  currency public.currency_code not null,
  updated_at timestamptz not null default now(),
  foreign key (gym_id, trainer_id) references public.trainers (gym_id, id) on delete cascade
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  category public.expense_category not null,
  description text not null check (length(btrim(description)) between 1 and 200),
  amount_minor bigint not null check (amount_minor > 0),
  currency public.currency_code not null,
  spent_on date not null,
  method public.payment_method not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index expenses_gym_date_idx on public.expenses (gym_id, spent_on desc);

create trigger trainer_compensation_updated_at before update on public.trainer_compensation for each row execute function private.set_updated_at();
create trigger expenses_updated_at before update on public.expenses for each row execute function private.set_updated_at();

alter table public.attendance enable row level security;
alter table public.trainer_compensation enable row level security;
alter table public.expenses enable row level security;

create policy "staff read attendance" on public.attendance
  for select to authenticated using (gym_id = (select private.auth_gym_id()) and (select private.is_staff()));
create policy "member reads own attendance" on public.attendance
  for select to authenticated using (member_id = (select private.auth_member_id()));
-- Check-in goes through public.check_in_member(); staff may correct or close a visit.
create policy "staff update attendance" on public.attendance
  for update to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_staff()))
  with check (gym_id = (select private.auth_gym_id()));
create policy "owner deletes attendance" on public.attendance
  for delete to authenticated using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));
revoke insert on public.attendance from authenticated, anon;

create policy "owner manages trainer pay" on public.trainer_compensation
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));

create policy "owner manages expenses" on public.expenses
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));

-- A membership covers this day in the gym's time zone.
create function private.has_active_membership(p_member uuid, p_on date) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.memberships m where m.member_id = p_member and p_on between m.start_date and m.end_date) $$;
revoke all on function private.has_active_membership(uuid, date) from public;

-- Front-desk check-in. Mirrors checkIn() in services/attendance.ts. QR check-in from the
-- member app needs signed, short-lived tokens validated by an Edge Function (not built yet),
-- so members cannot check themselves in.
create function public.check_in_member(p_member_id uuid, p_method public.check_in_method default 'manual')
returns public.attendance
language plpgsql security definer set search_path = ''
as $$
declare
  v_gym uuid := private.auth_gym_id();
  v_member public.members;
  v_require_active boolean;
  v_record public.attendance;
begin
  if not private.is_staff() then
    raise exception 'Only gym staff can check members in.' using errcode = '42501';
  end if;
  select * into v_member from public.members where id = p_member_id and gym_id = v_gym for update;
  if not found then
    raise exception 'This member no longer exists.' using errcode = 'P0002';
  end if;
  if v_member.archived_at is not null then
    raise exception '% is archived. Restore them first.', v_member.first_name using errcode = 'P0001';
  end if;
  if exists (select 1 from public.attendance where member_id = p_member_id and check_out_at is null) then
    raise exception '% is already checked in.', v_member.first_name using errcode = 'P0001';
  end if;
  select p_method = 'manual' or coalesce((s.settings #>> '{checkIn,requireActiveMembership}')::boolean, true)
    into v_require_active from public.gym_settings s where s.gym_id = v_gym;
  if coalesce(v_require_active, true) and not private.has_active_membership(p_member_id, private.gym_today()) then
    raise exception '% has no active membership today.', v_member.first_name using errcode = 'P0001';
  end if;
  insert into public.attendance (gym_id, member_id, method, recorded_by)
  values (v_gym, p_member_id, p_method, auth.uid())
  returning * into v_record;
  return v_record;
end;
$$;
