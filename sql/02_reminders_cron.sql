-- ============================================================
-- True Bearing — 02_reminders_cron.sql
-- Run AFTER the push-nudge function is deployed (setup guide step 6).
-- Calls push-nudge once an hour. The function decides who gets what:
--   7pm daily (only if nothing ticked), Sunday 6pm review, month-end scorecard.
--
-- BEFORE RUNNING: replace the two placeholders below.
--   YOUR-PROJECT-REF  → from your Supabase URL (https://YOUR-PROJECT-REF.supabase.co)
--   YOUR-CRON-SECRET  → the same CRON_SECRET you saved in Edge Function secrets
-- Do NOT commit this file to GitHub after filling it in. Paste it into the SQL
-- editor filled in, and keep the copy in the repo with the placeholders.
-- ============================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Remove an older copy if you run this twice
select cron.unschedule(jobid) from cron.job where jobname = 'true-bearing-reminders';

select cron.schedule(
  'true-bearing-reminders',
  '2 * * * *',   -- 2 minutes past every hour
  $$
  select net.http_post(
    url     := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/push-nudge',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','YOUR-CRON-SECRET'),
    body    := '{"mode":"cron"}'::jsonb
  );
  $$
);

-- CHECK: should show one row named true-bearing-reminders
select jobid, jobname, schedule, active from cron.job where jobname = 'true-bearing-reminders';
