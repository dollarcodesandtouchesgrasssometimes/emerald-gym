-- Emerald Gym 06: gym workout / nutrition templates and their assignment to members.
-- Templates are documents edited as a whole, so their days / meals stay jsonb in the same
-- shape as WorkoutTemplate.days and NutritionTemplate.meals (types/fitness.ts).

create table public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  description text not null default '' check (length(description) <= 1000),
  level public.difficulty not null default 'beginner',
  -- WorkoutTemplateDay[]: { name, exercises: { exerciseId, sets, reps, durationMinutes, restSeconds }[] }
  days jsonb not null default '[]' check (jsonb_typeof(days) = 'array'),
  -- Illustrative starter template shipped with the app (labelled as such in the UI).
  is_demo boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, id)
);

create table public.nutrition_templates (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  description text not null default '' check (length(description) <= 1000),
  calories integer not null check (calories between 0 and 10000),
  protein_grams numeric(6, 1) not null default 0 check (protein_grams >= 0),
  carbs_grams numeric(6, 1) not null default 0 check (carbs_grams >= 0),
  fat_grams numeric(6, 1) not null default 0 check (fat_grams >= 0),
  -- NutritionTemplateMeal[]: { meal, description, items?: { foodId, servings }[] }
  meals jsonb not null default '[]' check (jsonb_typeof(meals) = 'array'),
  is_demo boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, id)
);

-- One current workout plan and one current nutrition plan per member.
create table public.template_assignments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null,
  kind public.template_kind not null,
  workout_template_id uuid,
  nutrition_template_id uuid,
  trainer_id uuid,
  assigned_by uuid references auth.users (id) on delete set null,
  assigned_at timestamptz not null default now(),
  unique (member_id, kind),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade,
  foreign key (gym_id, workout_template_id) references public.workout_templates (gym_id, id) on delete cascade,
  foreign key (gym_id, nutrition_template_id) references public.nutrition_templates (gym_id, id) on delete cascade,
  foreign key (gym_id, trainer_id) references public.trainers (gym_id, id) on delete set null (trainer_id),
  check (
    (kind = 'workout' and workout_template_id is not null and nutrition_template_id is null)
    or (kind = 'nutrition' and nutrition_template_id is not null and workout_template_id is null)
  )
);
create index template_assignments_workout_idx on public.template_assignments (workout_template_id);
create index template_assignments_nutrition_idx on public.template_assignments (nutrition_template_id);

create trigger workout_templates_updated_at before update on public.workout_templates for each row execute function private.set_updated_at();
create trigger nutrition_templates_updated_at before update on public.nutrition_templates for each row execute function private.set_updated_at();

alter table public.workout_templates enable row level security;
alter table public.nutrition_templates enable row level security;
alter table public.template_assignments enable row level security;

-- Everyone in the gym can read templates (members browse programs and meal templates).
create policy "gym users read workout templates" on public.workout_templates
  for select to authenticated using (gym_id = (select private.auth_gym_id()));
create policy "owner and trainers write workout templates" on public.workout_templates
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.auth_role()) in ('owner', 'trainer'))
  with check (gym_id = (select private.auth_gym_id()) and (select private.auth_role()) in ('owner', 'trainer'));

create policy "gym users read nutrition templates" on public.nutrition_templates
  for select to authenticated using (gym_id = (select private.auth_gym_id()));
create policy "owner and trainers write nutrition templates" on public.nutrition_templates
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.auth_role()) in ('owner', 'trainer'))
  with check (gym_id = (select private.auth_gym_id()) and (select private.auth_role()) in ('owner', 'trainer'));

create policy "owner manages assignments" on public.template_assignments
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));
create policy "trainer manages own members' assignments" on public.template_assignments
  for all to authenticated
  using (gym_id = (select private.auth_gym_id())
         and member_id in (select m.id from public.members m where m.trainer_id = (select private.auth_trainer_id())))
  with check (gym_id = (select private.auth_gym_id())
         and member_id in (select m.id from public.members m where m.trainer_id = (select private.auth_trainer_id())));
create policy "member reads own assignments" on public.template_assignments
  for select to authenticated using (member_id = (select private.auth_member_id()));
