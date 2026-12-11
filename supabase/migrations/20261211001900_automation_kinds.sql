-- Emerald Gym 19: new automation options. Kept in its own file because PostgreSQL cannot
-- use a new enum value in the same transaction that adds it (migration 20 uses them).
alter type public.automation_kind add value if not exists 'inactive_member';
alter type public.report_frequency add value if not exists 'daily';
