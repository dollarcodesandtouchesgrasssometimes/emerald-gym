-- Emerald Gym 20: private owner notes, secure QR check-in, persistent notifications and the
-- automation runner.

-- === 1. Owner notes move out of members ======================================================
-- Members and trainers can read their own / assigned member rows, so the owner's private
-- notes column was visible to them. Notes now live in a staff-only table.
create table public.member_notes (
  member_id uuid primary key,
  gym_id uuid not null,
  notes text not null default '' check (length(notes) <= 2000),
  updated_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
insert into public.member_notes (member_id, gym_id, notes)
select id, gym_id, notes from public.members where notes <> '';
alter table public.members drop column notes;

create trigger member_notes_updated_at before update on public.member_notes for each row execute function private.set_updated_at();
create trigger member_notes_audit after insert or update or delete on public.member_notes for each row execute function private.audit_row();
alter table public.member_notes enable row level security;
create policy "staff manage member notes" on public.member_notes
  for all to authenticated
  using (gym_id = (select private.auth_gym_id()) and (select private.is_staff()))
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_staff()));
grant select, insert, update, delete on public.member_notes to authenticated;

-- === 2. Secure QR check-in ===================================================================
-- The member app asks for a one-time code that expires after 60 seconds; the front desk
-- submits it. Codes are random (two UUIDs, about 244 bits), stored only as a SHA-256 hash,
-- usable once, and only in the member's own gym. Not exposed through the API at all.
create table private.check_in_tokens (
  token_hash bytea primary key,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index check_in_tokens_member_idx on private.check_in_tokens (member_id);
revoke all on private.check_in_tokens from public, anon, authenticated;

create function public.issue_check_in_token()
returns table (token text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  v_member uuid := private.auth_member_id();
  v_gym uuid := private.auth_gym_id();
  v_token text;
  v_expires timestamptz := now() + interval '60 seconds';
begin
  if v_member is null then
    raise exception 'Only members can show a check-in code.' using errcode = '42501';
  end if;
  if exists (select 1 from public.members where id = v_member and archived_at is not null) then
    raise exception 'Your membership account is not active.' using errcode = 'P0001';
  end if;
  if not coalesce((select (s.settings #>> '{checkIn,qrEnabled}')::boolean from public.gym_settings s where s.gym_id = v_gym), true) then
    raise exception 'QR check-in is turned off at this gym. Check in at the front desk.' using errcode = 'P0001';
  end if;
  -- One live code per member: a new code cancels the previous one.
  delete from private.check_in_tokens t where t.member_id = v_member;
  v_token := 'EGQR1.' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into private.check_in_tokens (token_hash, gym_id, member_id, expires_at)
  values (sha256(convert_to(v_token, 'UTF8')), v_gym, v_member, v_expires);
  return query select v_token, v_expires;
end;
$$;

create function public.check_in_with_token(p_token text)
returns public.attendance
language plpgsql security definer set search_path = ''
as $$
declare
  v_row private.check_in_tokens;
begin
  if not private.is_staff() then
    raise exception 'Only gym staff can check members in.' using errcode = '42501';
  end if;
  if p_token is null or btrim(p_token) !~ '^EGQR1\.[0-9a-f]{64}$' then
    raise exception 'This is not an Emerald Gym check-in code.' using errcode = 'P0001';
  end if;
  if not coalesce((select (s.settings #>> '{checkIn,qrEnabled}')::boolean from public.gym_settings s where s.gym_id = private.auth_gym_id()), true) then
    raise exception 'QR check-in is turned off in Settings.' using errcode = 'P0001';
  end if;
  select * into v_row from private.check_in_tokens t
  where t.token_hash = sha256(convert_to(btrim(p_token), 'UTF8')) and t.gym_id = private.auth_gym_id()
  for update;
  if not found then
    raise exception 'This code is not valid. Ask the member to refresh the code in their app.' using errcode = 'P0001';
  end if;
  if v_row.used_at is not null then
    raise exception 'This code was already used. Ask the member to show a fresh code.' using errcode = 'P0001';
  end if;
  if v_row.expires_at < now() then
    raise exception 'This code has expired. Ask the member to refresh it.' using errcode = 'P0001';
  end if;
  update private.check_in_tokens set used_at = now() where token_hash = v_row.token_hash;
  -- Same rules as manual check-in: archived, duplicate visit, active membership.
  return public.check_in_member(v_row.member_id, 'qr');
end;
$$;

-- === 3. Notification preferences and persistent notifications ===============================
create table public.member_preferences (
  member_id uuid primary key default private.auth_member_id(),
  gym_id uuid not null default private.auth_gym_id(),
  membership_reminders boolean not null default true,
  activity_reminders boolean not null default true,
  announcements boolean not null default true,
  updated_at timestamptz not null default now(),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade
);
create trigger member_preferences_updated_at before update on public.member_preferences for each row execute function private.set_updated_at();
alter table public.member_preferences enable row level security;
create policy "member manages own preferences" on public.member_preferences
  for all to authenticated
  using (member_id = (select private.auth_member_id()))
  with check (member_id = (select private.auth_member_id()) and gym_id = (select private.auth_gym_id()));
grant select, insert, update on public.member_preferences to authenticated;

-- In-app messages produced by automations. One row per member per event: the unique
-- dedupe key is what stops a reminder being sent twice when the job runs again.
create table public.member_notifications (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null,
  member_id uuid not null,
  automation_rule_id uuid,
  kind public.automation_kind not null,
  title text not null check (length(title) between 1 and 120),
  body text not null check (length(body) between 1 and 1000),
  href text check (href is null or href ~ '^/member'),
  dedupe_key text not null check (length(dedupe_key) between 1 and 200),
  created_at timestamptz not null default now(),
  unique (member_id, dedupe_key),
  foreign key (gym_id, member_id) references public.members (gym_id, id) on delete cascade,
  foreign key (gym_id, automation_rule_id) references public.automation_rules (gym_id, id) on delete set null (automation_rule_id)
);
create index member_notifications_member_idx on public.member_notifications (member_id, created_at desc);
alter table public.member_notifications enable row level security;
create policy "member reads own notifications" on public.member_notifications
  for select to authenticated using (member_id = (select private.auth_member_id()));
grant select on public.member_notifications to authenticated;

-- Periodic owner reports are deduplicated per period through this key.
alter table public.notification_deliveries add column dedupe_key text;
create unique index notification_deliveries_dedupe_key on public.notification_deliveries (gym_id, dedupe_key) where dedupe_key is not null;

-- === 4. Automation rules: defaults and the runner ============================================
create function private.ensure_automation_rules(p_gym uuid) returns void
language sql security definer set search_path = ''
as $$
  insert into public.automation_rules (gym_id, kind, name, is_enabled, offset_days, frequency, channels, message_template)
  values
    (p_gym, 'membership_expiry', 'Membership expiry reminder', false, 5, 'weekly', '{in_app}', 'Hi {firstName}, your {planName} plan ends on {endDate}. Renew at the desk or in the app to keep training without a break.'),
    (p_gym, 'overdue_payment', 'Overdue payment reminder', false, 3, 'weekly', '{in_app}', 'Hi {firstName}, a payment of {amount} for your {planName} membership is pending. Please pay at the desk or share your UPI reference in the app.'),
    (p_gym, 'inactive_member', 'We miss you', false, 14, 'weekly', '{in_app}', 'Hi {firstName}, we have not seen you at {gymName} for {daysAway} days. Your plan is still active: come back for a session this week!'),
    (p_gym, 'welcome', 'Welcome message', false, 0, 'weekly', '{in_app}', 'Welcome to {gymName}, {firstName}! Your {planName} plan has started. Ask the front desk for a free orientation session.'),
    (p_gym, 'periodic_report', 'Owner business summary', false, 0, 'daily', '{in_app}', '{period} summary for {gymName}: {activeMembers} active members, {revenue} collected, {checkIns} check-ins, {newMembers} new members.')
  on conflict (gym_id, kind) do nothing
$$;

select private.ensure_automation_rules(id) from public.gyms;

create function private.fill_template(p_template text, p_values jsonb) returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v_result text := p_template;
  v_key text;
  v_value text;
begin
  for v_key, v_value in select key, value from jsonb_each_text(p_values) loop
    v_result := replace(v_result, '{' || v_key || '}', coalesce(v_value, ''));
  end loop;
  return left(v_result, 1000);
end;
$$;

create function private.format_minor(p_amount bigint, p_currency text) returns text
language sql immutable set search_path = ''
as $$ select p_currency || ' ' || to_char(p_amount / 100.0, 'FM999999999990.00') $$;

-- Runs every enabled rule for one gym (or all gyms). Safe to run any number of times a day:
-- member messages are unique per (member, dedupe key) and reports per (gym, period).
create function private.run_automations(p_gym uuid default null, p_rule uuid default null) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_gym public.gyms;
  v_rule public.automation_rules;
  v_today date;
  v_week text;
  v_count integer;
  v_total integer := 0;
  v_period text;
  v_days integer;
  v_message text;
  v_channel public.notification_channel;
begin
  for v_gym in select * from public.gyms g where p_gym is null or g.id = p_gym loop
    perform private.ensure_automation_rules(v_gym.id);
    v_today := (now() at time zone v_gym.time_zone)::date;
    v_week := to_char(v_today, 'IYYY-IW');

    for v_rule in select * from public.automation_rules r where r.gym_id = v_gym.id and r.is_enabled and (p_rule is null or r.id = p_rule) loop
      v_count := 0;

      if v_rule.kind = 'membership_expiry' then
        insert into public.member_notifications (gym_id, member_id, automation_rule_id, kind, title, body, href, dedupe_key)
        select v_gym.id, m.id, v_rule.id, v_rule.kind, 'Membership ending soon',
          private.fill_template(v_rule.message_template, jsonb_build_object('firstName', m.first_name, 'planName', p.name, 'endDate', to_char(t.end_date, 'DD Mon YYYY'), 'gymName', v_gym.name)),
          '/member/membership#renew', 'expiry:' || t.id
        from public.memberships t
        join public.members m on m.id = t.member_id and m.archived_at is null
        join public.membership_plans p on p.id = t.plan_id
        left join public.member_preferences pref on pref.member_id = m.id
        where t.gym_id = v_gym.id and t.end_date between v_today and v_today + v_rule.offset_days
          and coalesce(pref.membership_reminders, true)
          and not exists (select 1 from public.memberships n where n.member_id = t.member_id and n.start_date > t.end_date)
        on conflict (member_id, dedupe_key) do nothing;
        get diagnostics v_count = row_count;

      elsif v_rule.kind = 'overdue_payment' then
        insert into public.member_notifications (gym_id, member_id, automation_rule_id, kind, title, body, href, dedupe_key)
        select v_gym.id, m.id, v_rule.id, v_rule.kind, 'Payment pending',
          private.fill_template(v_rule.message_template, jsonb_build_object('firstName', m.first_name, 'planName', p.name, 'amount', private.format_minor(private.membership_due(t.id), t.currency), 'gymName', v_gym.name)),
          '/member/payments', 'overdue:' || t.id || ':' || v_week
        from public.memberships t
        join public.members m on m.id = t.member_id and m.archived_at is null
        join public.membership_plans p on p.id = t.plan_id
        left join public.member_preferences pref on pref.member_id = m.id
        where t.gym_id = v_gym.id and t.start_date <= v_today - v_rule.offset_days and t.end_date >= v_today - 30
          and private.membership_due(t.id) > 0
          and coalesce(pref.membership_reminders, true)
          and not exists (select 1 from public.payments x where x.membership_id = t.id and x.status = 'under_review')
        on conflict (member_id, dedupe_key) do nothing;
        get diagnostics v_count = row_count;

      elsif v_rule.kind = 'inactive_member' then
        insert into public.member_notifications (gym_id, member_id, automation_rule_id, kind, title, body, href, dedupe_key)
        select v_gym.id, m.id, v_rule.id, v_rule.kind, 'We miss you',
          private.fill_template(v_rule.message_template, jsonb_build_object('firstName', m.first_name, 'gymName', v_gym.name, 'daysAway', (v_today - coalesce(last_visit.on_date, t.start_date))::text)),
          '/member/attendance', 'inactive:' || m.id || ':' || v_week
        from public.memberships t
        join public.members m on m.id = t.member_id and m.archived_at is null
        left join public.member_preferences pref on pref.member_id = m.id
        left join lateral (
          select max((a.check_in_at at time zone v_gym.time_zone)::date) on_date from public.attendance a where a.member_id = m.id
        ) last_visit on true
        where t.gym_id = v_gym.id and v_today between t.start_date and t.end_date
          and coalesce(last_visit.on_date, t.start_date) <= v_today - greatest(v_rule.offset_days, 1)
          and coalesce(pref.activity_reminders, true)
        on conflict (member_id, dedupe_key) do nothing;
        get diagnostics v_count = row_count;

      elsif v_rule.kind = 'welcome' then
        -- Once per member, for a first membership that started in the last 7 days.
        insert into public.member_notifications (gym_id, member_id, automation_rule_id, kind, title, body, href, dedupe_key)
        select v_gym.id, m.id, v_rule.id, v_rule.kind, 'Welcome to ' || v_gym.name,
          private.fill_template(v_rule.message_template, jsonb_build_object('firstName', m.first_name, 'planName', p.name, 'gymName', v_gym.name)),
          '/member/card', 'welcome:' || m.id
        from public.memberships t
        join public.members m on m.id = t.member_id and m.archived_at is null
        join public.membership_plans p on p.id = t.plan_id
        where t.gym_id = v_gym.id and t.kind = 'new' and t.start_date between v_today - 7 and v_today
        on conflict (member_id, dedupe_key) do nothing;
        get diagnostics v_count = row_count;

      elsif v_rule.kind = 'periodic_report' then
        v_days := case v_rule.frequency when 'daily' then 1 when 'weekly' then 7 else 30 end;
        v_period := case v_rule.frequency when 'daily' then v_today::text when 'weekly' then v_week else to_char(v_today, 'YYYY-MM') end;
        v_message := private.fill_template(v_rule.message_template, jsonb_build_object(
          'period', initcap(v_rule.frequency::text),
          'gymName', v_gym.name,
          'activeMembers', (select count(distinct t.member_id) from public.memberships t join public.members m on m.id = t.member_id and m.archived_at is null where t.gym_id = v_gym.id and v_today between t.start_date and t.end_date)::text,
          'revenue', private.format_minor(coalesce((select sum(x.amount_minor) from public.payments x where x.gym_id = v_gym.id and x.status = 'paid' and (x.paid_at at time zone v_gym.time_zone)::date > v_today - v_days), 0)::bigint, v_gym.currency),
          'checkIns', (select count(*) from public.attendance a where a.gym_id = v_gym.id and (a.check_in_at at time zone v_gym.time_zone)::date > v_today - v_days)::text,
          'newMembers', (select count(*) from public.members m where m.gym_id = v_gym.id and m.joined_on > v_today - v_days)::text));
        foreach v_channel in array v_rule.channels loop
          insert into public.notification_deliveries (gym_id, source_kind, automation_rule_id, label, recipient_count, channel, status, message, dedupe_key)
          values (v_gym.id, 'automation', v_rule.id, v_rule.name, 1, v_channel,
            (case when v_channel = 'in_app' then 'sent' else 'not_connected' end)::public.delivery_status, v_message,
            'report:' || v_rule.id || ':' || v_period || ':' || v_channel)
          on conflict (gym_id, dedupe_key) where dedupe_key is not null do nothing;
          get diagnostics v_days = row_count;
          v_count := v_count + v_days;
        end loop;
        v_count := least(v_count, 1);
      end if;

      -- Audit trail for the owner: one record per channel for each run that reached someone.
      if v_count > 0 and v_rule.kind <> 'periodic_report' then
        foreach v_channel in array v_rule.channels loop
          insert into public.notification_deliveries (gym_id, source_kind, automation_rule_id, label, recipient_count, channel, status, message)
          values (v_gym.id, 'automation', v_rule.id, v_rule.name, v_count, v_channel,
            (case when v_channel = 'in_app' then 'sent' else 'not_connected' end)::public.delivery_status, left(v_rule.message_template, 4000));
        end loop;
      end if;
      update public.automation_rules set last_run_at = now() where id = v_rule.id;
      v_total := v_total + v_count;
    end loop;
  end loop;
  return v_total;
end;
$$;
revoke all on function private.run_automations(uuid, uuid), private.ensure_automation_rules(uuid), private.fill_template(text, jsonb), private.format_minor(bigint, text) from public, anon, authenticated;

-- "Run now" in the owner app: the same runner, for the owner's own gym only.
create function public.run_automations_now(p_rule_id uuid default null) returns integer
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'Only the gym owner can run automations.' using errcode = '42501';
  end if;
  if p_rule_id is not null and not exists (select 1 from public.automation_rules where id = p_rule_id and gym_id = private.auth_gym_id() and is_enabled) then
    raise exception 'Turn the rule on before running it.' using errcode = 'P0001';
  end if;
  return private.run_automations(private.auth_gym_id(), p_rule_id);
end;
$$;

-- New gyms get default settings rows for automations too.
create or replace function private.create_gym_with_owner(
  p_owner_email text,
  p_gym_name text,
  p_currency text default 'INR',
  p_time_zone text default 'Asia/Kolkata',
  p_locale text default 'en-IN'
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_gym uuid;
begin
  select id into v_user from auth.users where lower(email) = lower(btrim(p_owner_email));
  if v_user is null then
    raise exception 'No account with that email. Ask the owner to sign up first (or add the user under Authentication > Users).';
  end if;
  if exists (select 1 from public.profiles where id = v_user) then
    raise exception 'That account is already linked to a gym.';
  end if;
  insert into public.gyms (name, legal_name, currency, time_zone, locale)
  values (btrim(p_gym_name), btrim(p_gym_name), upper(p_currency), p_time_zone, p_locale)
  returning id into v_gym;
  insert into public.gym_settings (gym_id) values (v_gym);
  insert into public.profiles (id, gym_id, role, display_name) values (v_user, v_gym, 'owner', 'Owner');
  perform private.ensure_automation_rules(v_gym);
  return v_gym;
end;
$$;
revoke all on function private.create_gym_with_owner(text, text, text, text, text) from public, anon, authenticated;

-- === Function grants ============================================================================
revoke all on function public.issue_check_in_token(), public.check_in_with_token(text), public.run_automations_now(uuid) from public, anon;
grant execute on function public.issue_check_in_token(), public.check_in_with_token(text), public.run_automations_now(uuid) to authenticated, service_role;
