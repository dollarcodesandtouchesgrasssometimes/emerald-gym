-- Emerald Gym 15: account setup and member invitations.
--
-- Accounts never pick their own role. Two trusted paths create profiles:
--   1. The first owner: an administrator runs private.create_gym_with_owner() in the
--      SQL Editor after the owner has signed up (one Supabase project per client).
--   2. Members: the owner marks a member as invited; the member signs up with that same
--      email, confirms it, and public.claim_member_account() links the two.

alter table public.members add column app_invited_at timestamptz;

create function private.create_gym_with_owner(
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
  return v_gym;
end;
$$;
-- Only database administrators (SQL Editor / service role) may run it.
revoke all on function private.create_gym_with_owner(text, text, text, text, text) from public, anon, authenticated;

-- Links the signed-in user to the member record the owner invited, matched by a
-- CONFIRMED email address. Safe to call on every sign-in: returns the existing profile.
create function public.claim_member_account() returns public.profiles
language plpgsql security definer set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_email text;
  v_confirmed timestamptz;
  v_member public.members;
  v_matches integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = auth.uid();
  if found then
    return v_profile;
  end if;
  select email, email_confirmed_at into v_email, v_confirmed from auth.users where id = auth.uid();
  if v_confirmed is null then
    raise exception 'Confirm your email address first, then sign in again.' using errcode = 'P0001';
  end if;
  select count(*) into v_matches from public.members m
   where lower(m.email) = lower(v_email) and m.app_invited_at is not null and m.archived_at is null
     and not exists (select 1 from public.profiles p where p.member_id = m.id);
  if v_matches = 0 then
    raise exception 'No gym invitation was found for this email. Ask your gym to invite you to the app.' using errcode = 'P0002';
  end if;
  if v_matches > 1 then
    raise exception 'This email matches more than one member record. Ask your gym to fix it.' using errcode = 'P0001';
  end if;
  select m.* into v_member from public.members m
   where lower(m.email) = lower(v_email) and m.app_invited_at is not null and m.archived_at is null
     and not exists (select 1 from public.profiles p where p.member_id = m.id)
   for update;
  insert into public.profiles (id, gym_id, role, member_id, display_name)
  values (auth.uid(), v_member.gym_id, 'member', v_member.id, btrim(v_member.first_name || ' ' || v_member.last_name))
  returning * into v_profile;
  return v_profile;
end;
$$;
revoke all on function public.claim_member_account() from public, anon;
grant execute on function public.claim_member_account() to authenticated, service_role;

-- The owner keeps a record of simulated sends (WhatsApp / push are not connected).
-- Real deliveries ('queued', 'sent', 'failed') stay server-only.
grant insert on public.notification_deliveries to authenticated;
create policy "owner records simulated deliveries" on public.notification_deliveries
  for insert to authenticated
  with check (gym_id = (select private.auth_gym_id()) and (select private.is_owner())
              and status in ('simulated', 'not_connected', 'disabled'));
