-- A gym created with private.create_gym_with_owner starts with empty settings ('{}'). The app
-- then shows its default payment methods (cash, UPI, bank transfer, card on; wallet off), but
-- the database treated every unset method as switched off, so members were told "This
-- payment method is not available". Unset methods now follow the same defaults as the app
-- (src/config/business.ts). A method the owner switched off in Settings stays off.
create or replace function private.payment_method_enabled(p_gym uuid, p_method public.payment_method) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((s.settings #>> array['payments', 'enabledMethods', p_method::text])::boolean, p_method <> 'wallet')
  from public.gym_settings s where s.gym_id = p_gym
$$;
