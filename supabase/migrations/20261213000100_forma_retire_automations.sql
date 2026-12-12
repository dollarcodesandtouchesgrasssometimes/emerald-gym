-- FORMA 22: automations are retired from the FORMA product (code and data kept for the
-- Emerald App Engine). This makes sure they cannot run unexpectedly, without deleting
-- anything:
--   * removes the daily pg_cron job if migration 21 scheduled it;
--   * stops signed-in users calling run_automations_now() (the owner UI is gone).
-- automation_rules rows, automation messages and the private.run_automations() function
-- stay as they are. To bring automations back for a client, grant the function again and
-- re-run migration 21. Prepared locally; apply to a remote project only with approval.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'emerald-automations';
  end if;
end;
$$;

revoke execute on function public.run_automations_now(uuid) from authenticated;
