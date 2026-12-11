-- Emerald Gym 08: food database, food diary, saved meals and the meal planner.
-- Planned meals are kept apart from the diary: a plan is never counted as eaten until it is
-- logged, and each planned item can be logged only once (unique planned_item_id).

create table public.foods (
  id uuid primary key default gen_random_uuid(),
  -- null = shared library (starter / licensed); otherwise owned by a gym.
  gym_id uuid references public.gyms (id) on delete cascade,
  -- Set for a member's custom food (visible only to that member).
  created_by_member_id uuid,
  source public.food_source not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  cuisine public.cuisine not null default 'international',
  category public.food_category not null default 'other',
  serving_size text not null check (length(btrim(serving_size)) between 1 and 60),
  serving_grams numeric(7, 1) check (serving_grams > 0 and serving_grams <= 5000),
  calories numeric(7, 1) not null check (calories between 0 and 5000),
  protein_grams numeric(6, 1) not null default 0 check (protein_grams between 0 and 500),
  carbs_grams numeric(6, 1) not null default 0 check (carbs_grams between 0 and 1000),
  fat_grams numeric(6, 1) not null default 0 check (fat_grams between 0 and 500),
  diet public.diet_type not null,
  -- Licensing / attribution for imported datasets.
  data_source text not null default '' check (length(data_source) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (gym_id, created_by_member_id) references public.members (gym_id, id) on delete cascade,
  constraint foods_source_owner check (
    (source in ('starter', 'licensed') and gym_id is null and created_by_member_id is null)
    or (source = 'gym' and gym_id is not null and created_by_member_id is null)
    or (source = 'custom' and gym_id is not null and created_by_member_id is not null)
  )
);
create index foods_name_idx on public.foods (lower(name));
create index foods_member_idx on public.foods (created_by_member_id) where created_by_member_id is not null;

create table public.planned_meals (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null default private.auth_gym_id(),
  member_id uuid not null default private.auth_member_id(),
  plan_date date not null,
  meal public.meal_type not null,
  name text not null default '' check (length(name) <= 120),
  source public.planned_source not null default 'member',
  created_at timestamptz not null default now(),
  unique (member_id, id),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index planned_meals_member_date_idx on public.planned_meals (member_id, plan_date);

create table public.planned_meal_items (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default private.auth_member_id(),
  planned_meal_id uuid not null,
  position smallint not null default 0 check (position >= 0),
  food_id uuid not null references public.foods (id) on delete restrict,
  servings numeric(5, 2) not null check (servings > 0 and servings <= 50),
  foreign key (member_id, planned_meal_id) references public.planned_meals (member_id, id) on delete cascade
);
create index planned_meal_items_meal_idx on public.planned_meal_items (planned_meal_id);

create table public.nutrition_log_entries (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null default private.auth_gym_id(),
  member_id uuid not null default private.auth_member_id(),
  entry_date date not null,
  meal public.meal_type not null,
  food_id uuid not null references public.foods (id) on delete restrict,
  servings numeric(5, 2) not null check (servings > 0 and servings <= 50),
  logged_at timestamptz not null default now(),
  -- Set when copied from the planner: a planned item can be logged once.
  planned_item_id uuid unique references public.planned_meal_items (id) on delete set null,
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index nutrition_log_member_date_idx on public.nutrition_log_entries (member_id, entry_date);

-- member_id null = a starter meal shared by the gym.
create table public.saved_meals (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null default private.auth_gym_id(),
  member_id uuid default private.auth_member_id(),
  name text not null check (length(btrim(name)) between 1 and 80),
  meal public.meal_type,
  -- FoodPortion[]: { foodId, servings }
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array'),
  created_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index saved_meals_member_idx on public.saved_meals (member_id);

create trigger foods_updated_at before update on public.foods for each row execute function private.set_updated_at();

alter table public.foods enable row level security;
alter table public.planned_meals enable row level security;
alter table public.planned_meal_items enable row level security;
alter table public.nutrition_log_entries enable row level security;
alter table public.saved_meals enable row level security;

create policy "read library, gym and own foods" on public.foods
  for select to authenticated
  using (gym_id is null
         or (gym_id = (select private.auth_gym_id()) and created_by_member_id is null)
         or created_by_member_id = (select private.auth_member_id()));
create policy "member manages own custom foods" on public.foods
  for all to authenticated
  using (created_by_member_id = (select private.auth_member_id()))
  with check (source = 'custom' and created_by_member_id = (select private.auth_member_id())
              and gym_id = (select private.auth_gym_id()));
create policy "owner manages gym foods" on public.foods
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and source = 'gym' and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()) and source = 'gym' and (select private.is_owner()));

create policy "member manages own planned meals" on public.planned_meals
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id()));
create policy "member manages own planned items" on public.planned_meal_items
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()));

-- Diary entries only for today or earlier (gym time zone).
create policy "member manages own diary" on public.nutrition_log_entries
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id())
              and entry_date <= (select private.gym_today()));
create policy "trainer reads shared diary" on public.nutrition_log_entries
  for select to authenticated using ((select private.auth_trainer_id()) is not null and private.trainer_can_view(member_id));

create policy "member reads own and gym saved meals" on public.saved_meals
  for select to authenticated
  using (member_id = (select private.auth_member_id())
         or (member_id is null and gym_id = (select private.auth_gym_id())));
create policy "member manages own saved meals" on public.saved_meals
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id()));
create policy "owner manages gym saved meals" on public.saved_meals
  for all to authenticated
  using (member_id is null and gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (member_id is null and gym_id = (select private.auth_gym_id()) and (select private.is_owner()));

-- Copies planned meals into the diary, once per planned item. Mirrors logPlannedMeals().
create function public.log_planned_meals(p_planned_meal_ids uuid[])
returns table (added integer, skipped integer)
language plpgsql security invoker set search_path = ''
as $$
declare
  v_member uuid := private.auth_member_id();
  v_total integer;
begin
  if v_member is null then
    raise exception 'Only members can log meals.' using errcode = '42501';
  end if;
  if exists (select 1 from public.planned_meals where id = any(p_planned_meal_ids) and member_id = v_member and plan_date > private.gym_today()) then
    raise exception 'You can log a planned meal on its day or later, once you have eaten it.' using errcode = 'P0001';
  end if;
  select count(*) into v_total
    from public.planned_meal_items i join public.planned_meals pm on pm.id = i.planned_meal_id
   where pm.id = any(p_planned_meal_ids) and pm.member_id = v_member;

  insert into public.nutrition_log_entries (gym_id, member_id, entry_date, meal, food_id, servings, planned_item_id)
  select pm.gym_id, pm.member_id, pm.plan_date, pm.meal, i.food_id, i.servings, i.id
    from public.planned_meal_items i join public.planned_meals pm on pm.id = i.planned_meal_id
   where pm.id = any(p_planned_meal_ids) and pm.member_id = v_member
  on conflict (planned_item_id) do nothing;
  get diagnostics added = row_count;
  skipped := v_total - added;
  return next;
end;
$$;

-- Fills empty meal slots on the given days from a nutrition template. Existing plans are
-- kept. Mirrors applyTrainerPlan(); source is 'trainer' only for the assigned template.
create function public.apply_nutrition_template(p_template_id uuid, p_dates date[])
returns integer
language plpgsql security invoker set search_path = ''
as $$
declare
  v_member uuid := private.auth_member_id();
  v_template public.nutrition_templates;
  v_source public.planned_source;
  v_date date;
  v_meal jsonb;
  v_meal_type public.meal_type;
  v_planned uuid;
  v_added integer := 0;
begin
  if v_member is null then
    raise exception 'Only members can plan meals.' using errcode = '42501';
  end if;
  select * into v_template from public.nutrition_templates where id = p_template_id;
  if not found then
    raise exception 'This template no longer exists.' using errcode = 'P0002';
  end if;
  if exists (select 1 from unnest(p_dates) d where d < private.gym_today()) then
    raise exception 'Templates can only fill today and later days.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from jsonb_array_elements(v_template.meals) m where jsonb_array_length(coalesce(m -> 'items', '[]')) > 0) then
    raise exception 'This template has no foods to plan with yet.' using errcode = 'P0001';
  end if;
  v_source := case when exists (
    select 1 from public.template_assignments a
    where a.member_id = v_member and a.kind = 'nutrition' and a.nutrition_template_id = p_template_id
  ) then 'trainer' else 'member' end;

  foreach v_date in array p_dates loop
    for v_meal in select m from jsonb_array_elements(v_template.meals) m
                  where jsonb_array_length(coalesce(m -> 'items', '[]')) > 0 loop
      v_meal_type := (v_meal ->> 'meal')::public.meal_type;
      continue when exists (select 1 from public.planned_meals where member_id = v_member and plan_date = v_date and meal = v_meal_type);
      insert into public.planned_meals (plan_date, meal, name, source)
      values (v_date, v_meal_type, coalesce(v_meal ->> 'description', ''), v_source)
      returning id into v_planned;
      insert into public.planned_meal_items (planned_meal_id, position, food_id, servings)
      select v_planned, (ord - 1)::smallint, (item ->> 'foodId')::uuid, (item ->> 'servings')::numeric
        from jsonb_array_elements(v_meal -> 'items') with ordinality as t(item, ord);
      v_added := v_added + 1;
    end loop;
  end loop;
  return v_added;
end;
$$;
