-- Emerald Gym 09: water log, nutrition targets and fitness profiles (member-private).

create table public.water_log_entries (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null default private.auth_gym_id(),
  member_id uuid not null default private.auth_member_id(),
  entry_date date not null,
  millilitres integer not null check (millilitres between 1 and 2000),
  logged_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index water_log_member_date_idx on public.water_log_entries (member_id, entry_date);

-- Member-set goals. Limits match services/nutrition.ts: 1,200-5,000 kcal, macros within 15%
-- of the calorie target, water 1,000-6,000 ml. They are estimates, not prescriptions.
create table public.nutrition_targets (
  member_id uuid primary key default private.auth_member_id(),
  gym_id uuid not null default private.auth_gym_id(),
  calories integer not null check (calories between 1200 and 5000),
  protein_grams numeric(6, 1) not null check (protein_grams between 0 and 500),
  carbs_grams numeric(6, 1) not null check (carbs_grams between 0 and 1000),
  fat_grams numeric(6, 1) not null check (fat_grams between 0 and 500),
  water_millilitres integer not null default 2500 check (water_millilitres between 1000 and 6000),
  source public.target_source not null default 'member',
  updated_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade,
  constraint nutrition_targets_macros_match check (
    abs(protein_grams * 4 + carbs_grams * 4 + fat_grams * 9 - calories) <= calories * 0.15
  )
);

create table public.fitness_profiles (
  member_id uuid primary key default private.auth_member_id(),
  gym_id uuid not null default private.auth_gym_id(),
  height_cm numeric(5, 1) check (height_cm between 100 and 250),
  activity_level public.activity_level not null default 'moderate',
  diet public.diet_preference not null default 'any',
  goal_weight_kg numeric(5, 1) check (goal_weight_kg between 30 and 250),
  goal_body_fat_percent numeric(4, 1) check (goal_body_fat_percent between 5 and 50),
  goal_waist_cm numeric(5, 1) check (goal_waist_cm between 40 and 200),
  updated_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);

create trigger nutrition_targets_updated_at before update on public.nutrition_targets for each row execute function private.set_updated_at();
create trigger fitness_profiles_updated_at before update on public.fitness_profiles for each row execute function private.set_updated_at();

alter table public.water_log_entries enable row level security;
alter table public.nutrition_targets enable row level security;
alter table public.fitness_profiles enable row level security;

create policy "member manages own water log" on public.water_log_entries
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id())
              and entry_date <= (select private.gym_today()));

create policy "member manages own targets" on public.nutrition_targets
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id()));
create policy "trainer reads shared targets" on public.nutrition_targets
  for select to authenticated using ((select private.auth_trainer_id()) is not null and private.trainer_can_view(member_id));

create policy "member manages own fitness profile" on public.fitness_profiles
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id()));
create policy "trainer reads shared fitness profile" on public.fitness_profiles
  for select to authenticated using ((select private.auth_trainer_id()) is not null and private.trainer_can_view(member_id));
