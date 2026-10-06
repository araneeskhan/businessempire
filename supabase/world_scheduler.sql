-- Enable Supabase Cron (pg_cron) in Dashboard > Integrations first.
-- Run AFTER world.sql, as the SQL editor's postgres role. Re-running updates the named job.
select cron.schedule('business-empire-world', '15 seconds', 'select public.world_tick();');
