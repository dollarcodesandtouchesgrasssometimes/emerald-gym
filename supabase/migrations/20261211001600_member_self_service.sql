-- Emerald Gym 16: member self-service functions used by the app.
--
-- 1. replace_session_exercises: save a workout session's exercises and sets in one transaction.
-- The app edits a session as one unit (add / remove / reorder exercises, log sets). This
-- replaces the session's exercises and sets atomically, so a failed save never leaves a
-- half-written workout. SECURITY INVOKER: row-level security still applies, so a member
-- can only replace the exercises of their own sessions.

create function public.replace_session_exercises(p_session_id uuid, p_exercises jsonb)
returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_exercise jsonb;
  v_set jsonb;
  v_position integer := 0;
  v_set_index integer;
  v_exercise_id uuid;
begin
  if jsonb_typeof(p_exercises) <> 'array' or jsonb_array_length(p_exercises) > 60 then
    raise exception 'A workout can have up to 60 exercises.' using errcode = 'P0001';
  end if;
  perform 1 from public.workout_sessions where id = p_session_id and member_id = private.auth_member_id() for update;
  if not found then
    raise exception 'Workout not found.' using errcode = 'P0002';
  end if;

  delete from public.session_exercises where session_id = p_session_id;

  for v_exercise in select * from jsonb_array_elements(p_exercises) loop
    insert into public.session_exercises (session_id, position, exercise_id, rest_seconds)
    values (p_session_id, v_position, (v_exercise ->> 'exerciseId')::uuid, coalesce((v_exercise ->> 'restSeconds')::integer, 90))
    returning id into v_exercise_id;
    v_set_index := 0;
    for v_set in select * from jsonb_array_elements(coalesce(v_exercise -> 'sets', '[]')) loop
      if v_set_index >= 50 then
        raise exception 'An exercise can have up to 50 sets.' using errcode = 'P0001';
      end if;
      insert into public.session_sets (id, session_exercise_id, set_index, reps, weight_kg, duration_minutes, completed)
      values (coalesce((v_set ->> 'id')::uuid, gen_random_uuid()), v_exercise_id, v_set_index,
              (v_set ->> 'reps')::integer, (v_set ->> 'weightKg')::numeric, (v_set ->> 'durationMinutes')::numeric,
              coalesce((v_set ->> 'completed')::boolean, false));
      v_set_index := v_set_index + 1;
    end loop;
    v_position := v_position + 1;
  end loop;
end;
$$;
revoke all on function public.replace_session_exercises(uuid, jsonb) from public, anon;
grant execute on function public.replace_session_exercises(uuid, jsonb) to authenticated, service_role;

-- 2. update_my_goal: members choose their fitness goal (members cannot update their own row directly).
create function public.update_my_goal(p_goal public.fitness_goal) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_member uuid := private.auth_member_id();
begin
  if v_member is null then
    raise exception 'Only members can update their goal.' using errcode = '42501';
  end if;
  update public.members set goal = p_goal where id = v_member;
end;
$$;
revoke all on function public.update_my_goal(public.fitness_goal) from public, anon;
grant execute on function public.update_my_goal(public.fitness_goal) to authenticated, service_role;
