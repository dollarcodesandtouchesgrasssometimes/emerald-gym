-- Emerald Gym 11: announcements, member inbox state, automation rules and delivery records.
-- WhatsApp / push delivery and scheduled automations are NOT connected yet. Deliveries are
-- written by the server (Edge Functions / scheduler with the service role), never by the app.

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null check (length(btrim(body)) between 1 and 4000),
  audience public.announcement_audience not null default 'all',
  channels public.notification_channel[] not null default '{in_app}',
  status public.announcement_status not null default 'draft',
  is_pinned boolean not null default false,
  published_at timestamptz,
  expires_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, id),
  check ((status = 'published') = (published_at is not null)),
  check (expires_at is null or published_at is null or expires_at > published_at)
);
create index announcements_gym_idx on public.announcements (gym_id, status, published_at desc);

-- Which inbox items (announcements, payment updates, reminders) a member has read.
-- notification_key matches the inbox item ids the app builds, e.g. 'ann:<id>'.
create table public.notification_reads (
  member_id uuid not null default private.auth_member_id(),
  gym_id uuid not null default private.auth_gym_id(),
  notification_key text not null check (length(notification_key) between 1 and 120),
  read_at timestamptz not null default now(),
  primary key (member_id, notification_key),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);

create table public.automation_rules (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  kind public.automation_kind not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  is_enabled boolean not null default false,
  -- Expiry: days before end date. Overdue: days after due. Ignored for welcome / report.
  offset_days smallint not null default 0 check (offset_days between 0 and 90),
  frequency public.report_frequency not null default 'weekly',
  channels public.notification_channel[] not null default '{in_app}',
  -- Placeholders such as {firstName}, {planName}, {endDate}, {amount}.
  message_template text not null check (length(btrim(message_template)) between 1 and 1000),
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, id),
  unique (gym_id, kind)
);

-- One send of one message on one channel. Audit trail for the owner.
create table public.notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  source_kind public.delivery_source not null,
  announcement_id uuid,
  automation_rule_id uuid,
  label text not null default '' check (length(label) <= 120),
  recipient_count integer not null default 0 check (recipient_count >= 0),
  channel public.notification_channel not null,
  status public.delivery_status not null,
  message text not null default '' check (length(message) <= 4000),
  provider_message_id text,
  error text,
  created_at timestamptz not null default now(),
  foreign key (gym_id, announcement_id) references public.announcements (gym_id, id) on delete set null (announcement_id),
  foreign key (gym_id, automation_rule_id) references public.automation_rules (gym_id, id) on delete set null (automation_rule_id),
  check (source_kind <> 'automation' or announcement_id is null),
  check (source_kind <> 'announcement' or automation_rule_id is null)
);
create index notification_deliveries_gym_idx on public.notification_deliveries (gym_id, created_at desc);

create trigger announcements_updated_at before update on public.announcements for each row execute function private.set_updated_at();
create trigger automation_rules_updated_at before update on public.automation_rules for each row execute function private.set_updated_at();

-- Audiences the caller belongs to, so a member only sees announcements meant for them.
-- 'expiring' uses the same 7-day window as domain/membership.ts (EXPIRING_WITHIN_DAYS).
create function private.my_audiences() returns public.announcement_audience[]
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_member uuid := private.auth_member_id();
  v_today date := private.gym_today();
  v_result public.announcement_audience[] := '{all}';
begin
  if private.auth_role() = 'trainer' then
    return v_result || 'trainers'::public.announcement_audience;
  end if;
  if v_member is null then
    return v_result;
  end if;
  if exists (select 1 from public.memberships m where m.member_id = v_member and v_today between m.start_date and m.end_date) then
    v_result := v_result || 'active_members'::public.announcement_audience;
    if not exists (select 1 from public.memberships m where m.member_id = v_member and m.end_date > v_today + 7)
       and exists (select 1 from public.memberships m where m.member_id = v_member and m.end_date between v_today and v_today + 7) then
      v_result := v_result || 'expiring_members'::public.announcement_audience;
    end if;
  end if;
  return v_result;
end;
$$;
revoke all on function private.my_audiences() from public;
grant execute on function private.my_audiences() to authenticated, service_role;

alter table public.announcements enable row level security;
alter table public.notification_reads enable row level security;
alter table public.automation_rules enable row level security;
alter table public.notification_deliveries enable row level security;

create policy "owner manages announcements" on public.announcements
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));
create policy "gym users read published announcements for them" on public.announcements
  for select to authenticated
  using (gym_id = (select private.auth_gym_id()) and status = 'published'
         and (expires_at is null or expires_at > now())
         and audience in (select unnest(private.my_audiences())));

create policy "member manages own read marks" on public.notification_reads
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id()));

create policy "owner manages automations" on public.automation_rules
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()))
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));

create policy "owner reads deliveries" on public.notification_deliveries
  for select to authenticated using (gym_id = (select private.auth_gym_id()) and (select private.is_owner()));
revoke insert, update, delete on public.notification_deliveries from authenticated, anon;
