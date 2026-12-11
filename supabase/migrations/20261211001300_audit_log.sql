-- Emerald Gym 13: audit log for business records (who changed what, and when).
-- Written only by the trigger below. Private fitness tables are deliberately NOT audited,
-- so the owner never sees members' health data through the audit log.

create table public.audit_log (
  id bigint generated always as identity primary key,
  gym_id uuid references public.gyms (id) on delete cascade,
  actor_id uuid,
  actor_role text,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_gym_idx on public.audit_log (gym_id, created_at desc);
create index audit_log_record_idx on public.audit_log (table_name, record_id);

create function private.audit_row() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.audit_log (gym_id, actor_id, actor_role, action, table_name, record_id, old_data, new_data)
  values (
    coalesce((v_row ->> 'gym_id')::uuid, case when tg_table_name = 'gyms' then (v_row ->> 'id')::uuid end),
    auth.uid(),
    coalesce(auth.role(), current_user),
    tg_op,
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'payment_id', v_row ->> 'trainer_id', v_row ->> 'gym_id'),
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'gyms', 'gym_settings', 'profiles', 'members', 'membership_plans', 'memberships',
    'payments', 'payment_reviews', 'trainers', 'trainer_compensation', 'expenses',
    'template_assignments', 'announcements', 'automation_rules'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function private.audit_row()',
      t || '_audit', t);
  end loop;
end;
$$;

alter table public.audit_log enable row level security;
create policy "owner reads gym audit log" on public.audit_log
  for select to authenticated using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));
revoke insert, update, delete on public.audit_log from authenticated, anon;
