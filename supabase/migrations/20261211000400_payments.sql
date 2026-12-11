-- Emerald Gym 04: payments, payment proofs, payment reviews, renewals.
--
-- Payment rows are never written directly by the app. Every change goes through a
-- SECURITY DEFINER function below so the rules in services/payments.ts and
-- domain/payments.ts hold on the server, inside one transaction:
--   * only `paid` counts as received; amounts can never exceed what is owed;
--   * under_review -> paid only by the owner, only with settlement_verified;
--   * under_review -> rejected needs a reason;
--   * one payment under review per membership; references are unique unless rejected;
--   * receipt numbers are sequential per gym.
-- Gateway payments are NOT accepted from the client: they must come from a verified
-- payment-provider webhook (Edge Function using the service role), added on Day 3+.

-- "Today" in the caller's gym time zone (the database clock runs in UTC).
create function private.gym_today() returns date
language sql stable security definer set search_path = ''
as $$
  select (now() at time zone coalesce(
    (select g.time_zone from public.gyms g where g.id = private.auth_gym_id()), 'UTC'))::date
$$;
revoke all on function private.gym_today() from public;
grant execute on function private.gym_today() to authenticated, service_role;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null,
  membership_id uuid not null,
  amount_minor bigint not null check (amount_minor > 0),
  currency public.currency_code not null,
  method public.payment_method not null,
  channel public.payment_channel not null,
  status public.payment_status not null,
  paid_at timestamptz,
  receipt_number text,
  transaction_reference text not null default '' check (length(transaction_reference) <= 64),
  recorded_by public.payment_recorder not null,
  is_simulation boolean not null default false,
  notes text not null default '' check (length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, id),
  unique (gym_id, member_id, id),
  -- The membership must belong to the same member in the same gym.
  foreign key (gym_id, member_id, membership_id) references public.memberships (gym_id, member_id, id) on delete restrict,
  constraint payments_channel_matches_method check (
    (method = 'cash') = (channel = 'cash')
    and (method in ('upi', 'bank_transfer')) = (channel = 'manual_transfer')
    and (method in ('card', 'wallet')) = (channel = 'gateway')
  ),
  constraint payments_paid_has_receipt check ((status = 'paid') = (paid_at is not null and receipt_number is not null)),
  constraint payments_simulation_is_gateway check (not is_simulation or channel = 'gateway')
);
create unique index payments_receipt_key on public.payments (gym_id, receipt_number) where receipt_number is not null;
create unique index payments_reference_key on public.payments (gym_id, upper(transaction_reference))
  where transaction_reference <> '' and status <> 'rejected';
create unique index payments_one_review_per_membership on public.payments (membership_id) where status = 'under_review';
create index payments_member_idx on public.payments (member_id, created_at desc);
create index payments_gym_status_idx on public.payments (gym_id, status, created_at desc);

create table public.payment_proofs (
  payment_id uuid primary key,
  gym_id uuid not null,
  member_id uuid not null,
  -- Object path in the private `payment-proofs` bucket: <gym_id>/<member_id>/<file>. Null for
  -- a proof that is only a typed reference.
  storage_path text unique check (storage_path is null or storage_path like gym_id::text || '/' || member_id::text || '/%'),
  file_name text not null default '' check (length(file_name) <= 200),
  claimed_reference text not null default '' check (length(claimed_reference) <= 64),
  uploaded_at timestamptz not null default now(),
  -- Drawn sample proofs in seed data.
  is_mock boolean not null default false,
  foreign key (gym_id, member_id, payment_id) references public.payments (gym_id, member_id, id) on delete cascade
);

create table public.payment_reviews (
  payment_id uuid primary key,
  gym_id uuid not null,
  member_id uuid not null,
  decision public.review_decision not null,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz not null default now(),
  -- Owner confirmed the money actually arrived (account statement / cash drawer).
  settlement_verified boolean not null,
  reason text not null default '' check (length(reason) <= 1000),
  foreign key (gym_id, member_id, payment_id) references public.payments (gym_id, member_id, id) on delete cascade,
  check (decision <> 'approved' or settlement_verified),
  check (decision <> 'rejected' or length(btrim(reason)) > 0)
);

create trigger payments_updated_at before update on public.payments for each row execute function private.set_updated_at();

alter table public.payments enable row level security;
alter table public.payment_proofs enable row level security;
alter table public.payment_reviews enable row level security;

create policy "staff read payments" on public.payments
  for select to authenticated using (gym_id = (select private.auth_gym_id()) and (select private.is_staff()));
create policy "member reads own payments" on public.payments
  for select to authenticated using (member_id = (select private.auth_member_id()));
create policy "staff read proofs" on public.payment_proofs
  for select to authenticated using (gym_id = (select private.auth_gym_id()) and (select private.is_staff()));
create policy "member reads own proofs" on public.payment_proofs
  for select to authenticated using (member_id = (select private.auth_member_id()));
create policy "staff read reviews" on public.payment_reviews
  for select to authenticated using (gym_id = (select private.auth_gym_id()) and (select private.is_staff()));
create policy "member reads own reviews" on public.payment_reviews
  for select to authenticated using (member_id = (select private.auth_member_id()));

revoke insert, update, delete on public.payments, public.payment_proofs, public.payment_reviews from authenticated, anon;

-- --- Internal helpers -------------------------------------------------------------------------

-- What is still owed on a membership: price minus confirmed (paid) payments.
create function private.membership_due(p_membership uuid) returns bigint
language sql stable security definer set search_path = ''
as $$
  select m.price_minor - coalesce((
    select sum(p.amount_minor) from public.payments p where p.membership_id = m.id and p.status = 'paid'
  ), 0)
  from public.memberships m where m.id = p_membership
$$;

-- Takes the next receipt number for a gym. The UPDATE locks the gym row, so concurrent
-- approvals queue up and never share or skip a number (a rolled-back transaction gives
-- its number back).
create function private.next_receipt_number(p_gym uuid) returns text
language sql volatile security definer set search_path = ''
as $$
  update public.gyms set next_receipt_number = next_receipt_number + 1
  where id = p_gym
  returning receipt_prefix || lpad((next_receipt_number - 1)::text, 5, '0')
$$;

create function private.payment_method_enabled(p_gym uuid, p_method public.payment_method) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((s.settings #>> array['payments', 'enabledMethods', p_method::text])::boolean, false)
  from public.gym_settings s where s.gym_id = p_gym
$$;

create function private.channel_of(p_method public.payment_method) returns public.payment_channel
language sql immutable set search_path = ''
as $$
  select case p_method when 'cash' then 'cash' when 'upi' then 'manual_transfer' when 'bank_transfer' then 'manual_transfer' else 'gateway' end::public.payment_channel
$$;

revoke all on function private.membership_due(uuid), private.next_receipt_number(uuid), private.payment_method_enabled(uuid, public.payment_method) from public;

-- --- Owner / staff: record a payment received at the desk or by transfer --------------------

create function public.record_payment(
  p_membership_id uuid,
  p_amount_minor bigint,
  p_method public.payment_method,
  p_reference text,
  p_settlement_verified boolean,
  p_notes text default ''
) returns public.payments
language plpgsql security definer set search_path = ''
as $$
declare
  v_gym uuid := private.auth_gym_id();
  v_membership public.memberships;
  v_channel public.payment_channel := private.channel_of(p_method);
  v_reference text := btrim(coalesce(p_reference, ''));
  v_payment public.payments;
begin
  if not private.is_staff() then
    raise exception 'Only gym staff can record payments.' using errcode = '42501';
  end if;
  select * into v_membership from public.memberships where id = p_membership_id and gym_id = v_gym for update;
  if not found then
    raise exception 'Choose the membership this payment is for.' using errcode = 'P0002';
  end if;
  if v_channel = 'gateway' then
    raise exception 'Card and wallet payments go through the payment gateway, not manual recording.' using errcode = 'P0001';
  end if;
  if v_channel = 'cash' and not coalesce(p_settlement_verified, false) then
    raise exception 'Confirm you have received the cash before recording it.' using errcode = 'P0001';
  end if;
  if not private.payment_method_enabled(v_gym, p_method) then
    raise exception 'This payment method is turned off in Settings.' using errcode = 'P0001';
  end if;
  if coalesce(p_amount_minor, 0) <= 0 then
    raise exception 'Enter an amount above zero.' using errcode = 'P0001';
  end if;
  if p_amount_minor > private.membership_due(v_membership.id) then
    raise exception 'The amount is more than what is owed for this membership.' using errcode = 'P0001';
  end if;
  if v_channel = 'manual_transfer' and v_reference = '' then
    raise exception 'Enter the UPI / bank reference so the payment can be traced.' using errcode = 'P0001';
  end if;

  insert into public.payments (gym_id, member_id, membership_id, amount_minor, currency, method, channel, status,
                               paid_at, receipt_number, transaction_reference, recorded_by, notes)
  values (v_gym, v_membership.member_id, v_membership.id, p_amount_minor, v_membership.currency, p_method, v_channel,
          case when p_settlement_verified then 'paid' else 'under_review' end::public.payment_status,
          case when p_settlement_verified then now() end,
          case when p_settlement_verified then private.next_receipt_number(v_gym) end,
          v_reference, 'owner', btrim(coalesce(p_notes, '')))
  returning * into v_payment;

  if v_channel = 'manual_transfer' and p_settlement_verified then
    insert into public.payment_reviews (payment_id, gym_id, member_id, decision, reviewed_by, settlement_verified, reason)
    values (v_payment.id, v_gym, v_payment.member_id, 'approved', auth.uid(), true, 'Recorded by owner');
  end if;
  return v_payment;
end;
$$;

-- --- Member: submit a UPI / bank transfer for verification ------------------------------------

create function public.submit_manual_payment(
  p_membership_id uuid,
  p_method public.payment_method,
  p_reference text,
  p_proof_path text default null,
  p_proof_file_name text default ''
) returns public.payments
language plpgsql security definer set search_path = ''
as $$
declare
  v_member uuid := private.auth_member_id();
  v_gym uuid := private.auth_gym_id();
  v_membership public.memberships;
  v_due bigint;
  v_reference text := regexp_replace(coalesce(p_reference, ''), '\s', '', 'g');
  v_payment public.payments;
begin
  if v_member is null then
    raise exception 'Only members can submit a payment.' using errcode = '42501';
  end if;
  select * into v_membership from public.memberships where id = p_membership_id and member_id = v_member for update;
  if not found then
    raise exception 'Membership not found.' using errcode = 'P0002';
  end if;
  if private.channel_of(p_method) <> 'manual_transfer' or not private.payment_method_enabled(v_gym, p_method) then
    raise exception 'This payment method is not available. Choose another.' using errcode = 'P0001';
  end if;
  v_due := private.membership_due(v_membership.id);
  if v_due <= 0 then
    raise exception 'Nothing is owed on this membership.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.payments where membership_id = v_membership.id and status = 'under_review') then
    raise exception 'A payment for this membership is already being verified. Please wait for the gym to confirm it.' using errcode = 'P0001';
  end if;
  if v_reference !~ '^[A-Za-z0-9-]{6,35}$' then
    raise exception 'Use 6–35 letters or digits, as shown in your payment app.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.payments where gym_id = v_gym and upper(transaction_reference) = upper(v_reference) and status <> 'rejected') then
    raise exception 'This reference was already used for another payment.' using errcode = 'P0001';
  end if;
  if p_proof_path is not null and p_proof_path not like v_gym::text || '/' || v_member::text || '/%' then
    raise exception 'Upload the proof to your own folder.' using errcode = '42501';
  end if;

  insert into public.payments (gym_id, member_id, membership_id, amount_minor, currency, method, channel, status,
                               transaction_reference, recorded_by)
  values (v_gym, v_member, v_membership.id, v_due, v_membership.currency, p_method, 'manual_transfer', 'under_review',
          v_reference, 'member')
  returning * into v_payment;

  insert into public.payment_proofs (payment_id, gym_id, member_id, storage_path, file_name, claimed_reference)
  values (v_payment.id, v_gym, v_member, p_proof_path, left(coalesce(p_proof_file_name, ''), 200), v_reference);
  return v_payment;
end;
$$;

-- --- Owner: approve or reject a payment under review ------------------------------------------

create function public.approve_payment(p_payment_id uuid, p_settlement_verified boolean, p_note text default '')
returns public.payments
language plpgsql security definer set search_path = ''
as $$
declare
  v_gym uuid := private.auth_gym_id();
  v_payment public.payments;
begin
  if not private.is_owner() then
    raise exception 'Only the gym owner can approve payments.' using errcode = '42501';
  end if;
  if not coalesce(p_settlement_verified, false) then
    raise exception 'Confirm that you checked the money actually reached your account. A screenshot alone is not proof of payment.' using errcode = 'P0001';
  end if;
  select * into v_payment from public.payments where id = p_payment_id and gym_id = v_gym for update;
  if not found then
    raise exception 'This payment no longer exists.' using errcode = 'P0002';
  end if;
  if v_payment.status <> 'under_review' then
    raise exception 'Only payments waiting for review can be approved.' using errcode = 'P0001';
  end if;
  perform 1 from public.memberships where id = v_payment.membership_id for update;
  if v_payment.amount_minor > private.membership_due(v_payment.membership_id) then
    raise exception 'Approving this would collect more than is owed for the membership. Reject it instead.' using errcode = 'P0001';
  end if;

  update public.payments
     set status = 'paid', paid_at = now(), receipt_number = private.next_receipt_number(v_gym)
   where id = v_payment.id
   returning * into v_payment;
  insert into public.payment_reviews (payment_id, gym_id, member_id, decision, reviewed_by, settlement_verified, reason)
  values (v_payment.id, v_gym, v_payment.member_id, 'approved', auth.uid(), true, btrim(coalesce(p_note, '')));
  return v_payment;
end;
$$;

create function public.reject_payment(p_payment_id uuid, p_reason text)
returns public.payments
language plpgsql security definer set search_path = ''
as $$
declare
  v_gym uuid := private.auth_gym_id();
  v_payment public.payments;
begin
  if not private.is_owner() then
    raise exception 'Only the gym owner can reject payments.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'Give a reason so the member knows what to fix.' using errcode = 'P0001';
  end if;
  select * into v_payment from public.payments where id = p_payment_id and gym_id = v_gym for update;
  if not found then
    raise exception 'This payment no longer exists.' using errcode = 'P0002';
  end if;
  if v_payment.status <> 'under_review' then
    raise exception 'Only payments waiting for review can be rejected.' using errcode = 'P0001';
  end if;
  update public.payments set status = 'rejected' where id = v_payment.id returning * into v_payment;
  insert into public.payment_reviews (payment_id, gym_id, member_id, decision, reviewed_by, settlement_verified, reason)
  values (v_payment.id, v_gym, v_payment.member_id, 'rejected', auth.uid(), false, btrim(p_reason));
  return v_payment;
end;
$$;

-- --- Member renewals (need payment status, so they live here) ---------------------------------

-- A booked term that has not started and has no paid / pending / under-review payment.
create function private.membership_is_changeable(p_membership uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select m.start_date > private.gym_today()
     and not exists (
       select 1 from public.payments pay
       where pay.membership_id = m.id and pay.status in ('paid', 'under_review', 'pending')
     )
  from public.memberships m where m.id = p_membership
$$;

-- Books the next term on a plan, or switches the plan of an unpaid booked renewal.
-- Mirrors requestRenewal() in services/member-portal.ts.
create function public.request_renewal(p_plan_id uuid) returns public.memberships
language plpgsql security definer set search_path = ''
as $$
declare
  v_member uuid := private.auth_member_id();
  v_gym uuid := private.auth_gym_id();
  v_plan public.membership_plans;
  v_changeable uuid;
  v_has_booked boolean;
  v_latest_end date;
  v_start date;
  v_today date := private.gym_today();
  v_result public.memberships;
begin
  if v_member is null then
    raise exception 'Only members can request a renewal.' using errcode = '42501';
  end if;
  -- Serialise renewals for this member.
  perform 1 from public.members where id = v_member for update;

  select * into v_plan from public.membership_plans where id = p_plan_id and gym_id = v_gym and is_active;
  if not found then
    raise exception 'This plan is no longer available. Please choose another.' using errcode = 'P0001';
  end if;

  select bool_or(start_date > v_today) into v_has_booked from public.memberships where member_id = v_member;
  select id into v_changeable from public.memberships
   where member_id = v_member and private.membership_is_changeable(id)
   order by start_date limit 1;
  if coalesce(v_has_booked, false) and v_changeable is null then
    raise exception 'Your next membership is already booked and paid (or being verified).' using errcode = 'P0001';
  end if;

  if v_changeable is not null then
    update public.memberships
       set plan_id = v_plan.id,
           price_minor = private.effective_price(v_plan.price_minor, v_plan.discount_percent),
           currency = v_plan.currency,
           end_date = (start_date + make_interval(months => v_plan.duration_months))::date - 1
     where id = v_changeable
     returning * into v_result;
    return v_result;
  end if;

  select max(end_date) into v_latest_end from public.memberships where member_id = v_member;
  v_start := case when v_latest_end is not null and v_latest_end >= v_today then v_latest_end + 1 else v_today end;

  insert into public.memberships (gym_id, member_id, plan_id, start_date, end_date, price_minor, currency, kind, created_by)
  values (
    v_gym, v_member, v_plan.id, v_start,
    (v_start + make_interval(months => v_plan.duration_months))::date - 1,
    private.effective_price(v_plan.price_minor, v_plan.discount_percent), v_plan.currency,
    case when v_latest_end is null then 'new' else 'renewal' end::public.membership_kind,
    auth.uid()
  )
  returning * into v_result;
  return v_result;
end;
$$;

create function public.cancel_renewal(p_membership_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_member uuid := private.auth_member_id();
begin
  if v_member is null then
    raise exception 'Only members can cancel a renewal.' using errcode = '42501';
  end if;
  perform 1 from public.memberships where id = p_membership_id and member_id = v_member for update;
  if not found then
    raise exception 'Membership not found.' using errcode = 'P0002';
  end if;
  if not private.membership_is_changeable(p_membership_id) then
    raise exception 'Only an unpaid renewal that has not started can be cancelled. Contact the front desk for anything else.' using errcode = 'P0001';
  end if;
  delete from public.memberships where id = p_membership_id;
end;
$$;
