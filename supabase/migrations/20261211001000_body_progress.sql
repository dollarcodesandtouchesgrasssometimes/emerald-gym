-- Emerald Gym 10: body measurements and progress photos (member-private).

create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null default private.auth_gym_id(),
  member_id uuid not null default private.auth_member_id(),
  measured_on date not null,
  -- Limits match services/body-progress.ts.
  weight_kg numeric(5, 2) check (weight_kg between 25 and 300),
  body_fat_percent numeric(4, 1) check (body_fat_percent between 3 and 60),
  waist_cm numeric(5, 1) check (waist_cm between 40 and 200),
  chest_cm numeric(5, 1) check (chest_cm between 50 and 200),
  hips_cm numeric(5, 1) check (hips_cm between 50 and 200),
  arm_cm numeric(5, 1) check (arm_cm between 15 and 80),
  thigh_cm numeric(5, 1) check (thigh_cm between 25 and 120),
  shoulders_cm numeric(5, 1) check (shoulders_cm between 70 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- One entry per member per day (the app upserts).
  unique (member_id, measured_on),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade,
  check (num_nonnulls(weight_kg, body_fat_percent, waist_cm, chest_cm, hips_cm, arm_cm, thigh_cm, shoulders_cm) > 0)
);

-- The image itself lives in the private `progress-photos` bucket at <member_id>/<file>.
-- Only the member can read it: no owner, staff or trainer policy exists on purpose.
create table public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null default private.auth_gym_id(),
  member_id uuid not null default private.auth_member_id(),
  taken_on date not null,
  pose public.photo_pose not null,
  storage_path text not null unique check (storage_path like member_id::text || '/%'),
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create index progress_photos_member_idx on public.progress_photos (member_id, taken_on desc);

create trigger body_measurements_updated_at before update on public.body_measurements for each row execute function private.set_updated_at();

alter table public.body_measurements enable row level security;
alter table public.progress_photos enable row level security;

create policy "member manages own measurements" on public.body_measurements
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id())
              and measured_on <= (select private.gym_today()));
create policy "trainer reads shared measurements" on public.body_measurements
  for select to authenticated using ((select private.auth_trainer_id()) is not null and private.trainer_can_view(member_id));

create policy "member manages own photos" on public.progress_photos
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id()));
