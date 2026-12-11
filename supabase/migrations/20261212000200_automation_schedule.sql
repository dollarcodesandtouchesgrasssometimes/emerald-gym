-- Emerald Gym 21: run the automations every morning with pg_cron (02:30 UTC = 08:00 IST).
-- pg_cron is a Supabase-supported extension; this file does nothing where it is not
-- available (for example the local test database). Re-running replaces the same job.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    execute $job$ select cron.schedule('emerald-automations', '30 2 * * *', 'select private.run_automations()') $job$;
  else
    raise notice 'pg_cron is not available here: automations run only from "Run now".';
  end if;
end;
$$;
