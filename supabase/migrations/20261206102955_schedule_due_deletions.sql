-- Runs the account-deletion executor daily at 03:15 UTC. Only accounts whose 7-day window has ended are erased.
-- Rollback: select cron.unschedule('run-due-deletions');
create extension if not exists pg_cron;
select cron.schedule('run-due-deletions', '15 3 * * *', $$select public.run_due_deletions()$$);
