-- Emerald Gym 14: private storage buckets, their policies, and final privilege hardening.

-- --- Storage -----------------------------------------------------------------------------
-- Both buckets are private: files are served only through short-lived signed URLs.
-- exercise-media and brand-assets buckets are added when licensed media / logo upload exist.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('payment-proofs', 'payment-proofs', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('progress-photos', 'progress-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- payment-proofs/<gym_id>/<member_id>/<file>: member uploads and reads their own; owner and
-- staff of that gym read. Nobody updates or deletes from the app (proofs are evidence).
create policy "member uploads own payment proof" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'payment-proofs'
              and (storage.foldername(name))[1] = (select private.auth_gym_id())::text
              and (storage.foldername(name))[2] = (select private.auth_member_id())::text);
create policy "member reads own payment proofs" on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-proofs'
         and (storage.foldername(name))[1] = (select private.auth_gym_id())::text
         and (storage.foldername(name))[2] = (select private.auth_member_id())::text);
create policy "staff read gym payment proofs" on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-proofs'
         and (storage.foldername(name))[1] = (select private.auth_gym_id())::text
         and (select private.is_staff()));

-- progress-photos/<member_id>/<file>: the member only. No owner, staff or trainer access.
create policy "member reads own progress photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select private.auth_member_id())::text);
create policy "member uploads own progress photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select private.auth_member_id())::text);
create policy "member replaces own progress photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select private.auth_member_id())::text)
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select private.auth_member_id())::text);
create policy "member deletes own progress photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select private.auth_member_id())::text);

-- --- Privileges: deny by default ------------------------------------------------------------
-- The app always signs in, so the anonymous role gets nothing. RLS already denies rows
-- without a matching policy; removing the grants is a second lock.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;

-- Functions are executable by PUBLIC by default. Only the RPCs below are callable, and
-- only by signed-in users; each checks the caller's role inside.
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon;
grant execute on function
  public.update_my_contact(text, text, text, text),
  public.set_fitness_sharing(boolean),
  public.request_renewal(uuid),
  public.cancel_renewal(uuid),
  public.record_payment(uuid, bigint, public.payment_method, text, boolean, text),
  public.submit_manual_payment(uuid, public.payment_method, text, text, text),
  public.approve_payment(uuid, boolean, text),
  public.reject_payment(uuid, text),
  public.check_in_member(uuid, public.check_in_method),
  public.finish_workout_session(uuid, text),
  public.log_planned_meals(uuid[]),
  public.apply_nutrition_template(uuid, date[])
to authenticated, service_role;

-- Private helpers: only those evaluated as the caller (policies, column defaults, triggers)
-- are executable; the rest run only inside SECURITY DEFINER functions.
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.auth_gym_id(), private.auth_role(), private.is_owner(), private.is_staff(),
  private.auth_member_id(), private.auth_trainer_id(), private.trainer_can_view(uuid),
  private.gym_today(), private.my_audiences()
to authenticated, service_role;
