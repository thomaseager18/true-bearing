-- ============================================================
-- True Bearing — 03_grants.sql   (added 11 Dec 2026)
-- Run in Supabase → SQL Editor AFTER 01_tables.sql. Safe to re-run.
--
-- Why: newer Supabase projects no longer hand out table permissions
-- automatically. Without these grants nobody can use the tables:
-- not the server functions ("permission denied for table google_tokens")
-- and not the signed-in user (saving goals and tasks fails).
--
-- What it does:
--   * server functions (service_role): full access to every table
--   * signed-in users (authenticated): read/write the 7 app tables,
--     still limited to their OWN rows by the row level security rules
--   * private tables (google_tokens, notification_log): server only
--   * outsiders (anon): nothing, as before
-- ============================================================

grant usage on schema public to authenticated, service_role;

-- Server functions: everything
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Signed-in users: the app tables only (row level security still applies)
grant select, insert, update, delete on
  public.goals, public.tasks, public.numbers_versions, public.life_events,
  public.weekly_reviews, public.user_settings, public.push_subscriptions
to authenticated;

-- Private tables stay closed to the app and to outsiders
revoke all on public.google_tokens    from anon, authenticated;
revoke all on public.notification_log from anon, authenticated;

-- Outsiders: nothing
revoke all on all tables in schema public from anon;

-- CHECK: who can do what. Expect:
--   service_role on all 9 tables; authenticated on the 7 app tables only; no anon rows
select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as can
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon','authenticated','service_role')
  and table_name in ('goals','tasks','numbers_versions','life_events','weekly_reviews',
                     'user_settings','push_subscriptions','google_tokens','notification_log')
group by table_name, grantee
order by table_name, grantee;
