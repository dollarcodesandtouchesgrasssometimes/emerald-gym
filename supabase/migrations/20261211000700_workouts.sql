-- Emerald Gym 07: exercise library, routines, workout sessions and sets.
--
-- Member-owned fitness tables share one pattern:
--   * gym_id and member_id default to the signed-in member, so the app does not send them;
--   * the member reads and writes only their own rows;
--   * their assigned trainer may READ them only if the member opted in
--     (members.share_fitness_with_trainer);
--   * owners and staff get NO access: fitness logs are private personal data.

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  -- null = the shared starter library; otherwise an exercise the gym added.
  gym_id uuid references public.gyms (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  primary_muscle public.muscle_group not null,
  secondary_muscles public.muscle_group[] not null default '{}',
  equipment public.equipment not null,
  difficulty public.difficulty not null,
  tracking public.exercise_tracking not null,
  instructions text not null default '' check (length(instructions) <= 500),
  steps text[] not null default '{}',
  -- Path in a media bucket once licensed media exists. Null = app shows a placeholder.
  media_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index exercises_library_name_key on public.exercises (lower(name)) where gym_id is null;
create unique index exercises_gym_name_key on public.exercises (gym_id, lower(name)) where gym_id is not null;

create table public.workout_routines (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null default private.auth_gym_id(),
  member_id uuid not null default private.auth_member_id(),
  name text not null check (length(btrim(name)) between 1 and 80),
  description text not null default '' check (length(description) <= 1000),
  source public.routine_source not null default 'member',
  trainer_id uuid,
  program_id uuid,
  -- 0 = Sunday ... 6 = Saturday
  scheduled_days smallint[] not null default '{}' check (scheduled_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  -- RoutineExercise[]: { exerciseId, sets, reps, durationMinutes, restSeconds, weightKg }
  exercises jsonb not null default '[]' check (jsonb_typeof(exercises) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, id),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade,
  foreign key (gym_id, trainer_id) references public.trainers (gym_id, id) on delete set null (trainer_id),
  foreign key (gym_id, program_id) references public.workout_templates (gym_id, id) on delete set null (program_id)
);
create index workout_routines_member_idx on public.workout_routines (member_id);

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null default private.auth_gym_id(),
  member_id uuid not null default private.auth_member_id(),
  routine_id uuid,
  name text not null check (length(btrim(name)) between 1 and 80),
  started_at timestamptz not null default now(),
  -- null while the workout is in progress
  completed_at timestamptz,
  notes text not null default '' check (length(notes) <= 1000),
  -- Total paused time, and when the current pause began (active sessions only).
  paused_ms bigint not null default 0 check (paused_ms >= 0),
  paused_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, id),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade,
  foreign key (member_id, routine_id) references public.workout_routines (member_id, id) on delete set null (routine_id),
  check (completed_at is null or completed_at >= started_at),
  check (completed_at is null or paused_at is null)
);
-- One workout in progress per member.
create unique index workout_sessions_one_active on public.workout_sessions (member_id) where completed_at is null;
create index workout_sessions_member_idx on public.workout_sessions (member_id, started_at desc);

create table public.session_exercises (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default private.auth_member_id(),
  session_id uuid not null,
  position smallint not null check (position >= 0),
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  rest_seconds integer not null default 90 check (rest_seconds between 0 and 900),
  unique (member_id, id),
  unique (session_id, position),
  foreign key (member_id, session_id) references public.workout_sessions (member_id, id) on delete cascade
);
create index session_exercises_exercise_idx on public.session_exercises (member_id, exercise_id);

-- Normalised so history, volume and personal records can be queried per exercise.
create table public.session_sets (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default private.auth_member_id(),
  session_exercise_id uuid not null,
  set_index smallint not null check (set_index >= 0),
  reps integer check (reps between 0 and 1000),
  weight_kg numeric(6, 2) check (weight_kg between 0 and 1000),
  duration_minutes numeric(6, 2) check (duration_minutes between 0 and 600),
  completed boolean not null default false,
  unique (session_exercise_id, set_index),
  foreign key (member_id, session_exercise_id) references public.session_exercises (member_id, id) on delete cascade
);

create trigger exercises_updated_at before update on public.exercises for each row execute function private.set_updated_at();
create trigger workout_routines_updated_at before update on public.workout_routines for each row execute function private.set_updated_at();
create trigger workout_sessions_updated_at before update on public.workout_sessions for each row execute function private.set_updated_at();

-- Trainer-assigned routines: the member may only change which days it is scheduled on.
create function private.guard_trainer_routine() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.source = 'trainer' and private.auth_member_id() is not null
     and (new.name, new.description, new.source, new.trainer_id, new.program_id, new.exercises)
         is distinct from (old.name, old.description, old.source, old.trainer_id, old.program_id, old.exercises) then
    raise exception 'This routine was set by your trainer. You can change its schedule; ask your trainer to change the rest.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger workout_routines_guard_trainer before update on public.workout_routines
  for each row execute function private.guard_trainer_routine();

alter table public.exercises enable row level security;
alter table public.workout_routines enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.session_exercises enable row level security;
alter table public.session_sets enable row level security;

create policy "read library and gym exercises" on public.exercises
  for select to authenticated using (gym_id is null or gym_id = (select private.auth_gym_id()));
create policy "owner manages gym exercises" on public.exercises
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));

create policy "member manages own routines" on public.workout_routines
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id())
              and (source <> 'trainer' or trainer_id is not null));
create policy "trainer reads shared routines" on public.workout_routines
  for select to authenticated using ((select private.auth_trainer_id()) is not null and private.trainer_can_view(member_id));

create policy "member manages own sessions" on public.workout_sessions
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id()));
create policy "trainer reads shared sessions" on public.workout_sessions
  for select to authenticated using ((select private.auth_trainer_id()) is not null and private.trainer_can_view(member_id));

create policy "member manages own session exercises" on public.session_exercises
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()));
create policy "trainer reads shared session exercises" on public.session_exercises
  for select to authenticated using ((select private.auth_trainer_id()) is not null and private.trainer_can_view(member_id));

create policy "member manages own sets" on public.session_sets
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()));
create policy "trainer reads shared sets" on public.session_sets
  for select to authenticated using ((select private.auth_trainer_id()) is not null and private.trainer_can_view(member_id));

-- Finishes the caller's workout in one transaction, like finishSession() in
-- services/workouts.ts: needs at least one completed set, drops unticked sets and
-- exercises left without sets, and closes any open pause.
create function public.finish_workout_session(p_session_id uuid, p_notes text default null)
returns public.workout_sessions
language plpgsql security invoker set search_path = ''
as $$
declare
  v_session public.workout_sessions;
begin
  select * into v_session from public.workout_sessions
   where id = p_session_id and member_id = private.auth_member_id() for update;
  if not found then
    raise exception 'Workout not found.' using errcode = 'P0002';
  end if;
  if v_session.completed_at is not null then
    raise exception 'This workout is already finished.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.session_sets s join public.session_exercises e on e.id = s.session_exercise_id
    where e.session_id = p_session_id and s.completed
  ) then
    raise exception 'Complete at least one set before finishing, or discard the workout.' using errcode = 'P0001';
  end if;

  delete from public.session_sets s using public.session_exercises e
   where e.id = s.session_exercise_id and e.session_id = p_session_id and not s.completed;
  delete from public.session_exercises e
   where e.session_id = p_session_id and not exists (select 1 from public.session_sets s where s.session_exercise_id = e.id);

  update public.workout_sessions
     set completed_at = now(),
         paused_ms = paused_ms + coalesce((extract(epoch from (now() - paused_at)) * 1000)::bigint, 0),
         paused_at = null,
         notes = coalesce(left(p_notes, 1000), notes)
   where id = p_session_id
   returning * into v_session;
  return v_session;
end;
$$;
