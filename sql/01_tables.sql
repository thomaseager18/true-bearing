-- ============================================================
-- True Bearing — 01_tables.sql
-- Run ONCE in Supabase → SQL Editor on the NEW True Bearing project.
-- Safe to re-run: uses "if not exists" and drops/recreates policies.
-- Every table has row level security: you only ever see your own rows.
-- ============================================================

-- Close the Supabase default that makes new tables readable without a login
alter default privileges for role postgres in schema public revoke select on tables from anon;
alter default privileges for role postgres in schema public revoke all on tables from anon;

-- ---------- Goals: 5-year, year, month, week, and extras ----------
create table if not exists public.goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parent_id     uuid references public.goals(id) on delete set null,
  level         text not null check (level in ('five','year','month','week','extra')),
  title         text not null,
  kind          text not null default 'money' check (kind in ('money','health','family','skills','other')),
  target        numeric,            -- money target (5-year, year)
  units         integer,            -- e.g. houses in a month goal
  unit_income   numeric,            -- monthly income each unit brings once finished
  cost          numeric,            -- for extras like a holiday
  fund          text check (fund in ('fun','plan')),  -- extras: inside fun budget, or comes out of savings
  how           text,
  start_date    date,
  due_date      date,
  status        text not null default 'active' check (status in ('active','done','cancelled','paused')),
  move_count    integer not null default 0,
  history       jsonb not null default '[]'::jsonb,
  cancel_reason text,
  note          text,
  off_plan      boolean not null default false,
  sort          integer not null default 0,
  gcal_event_id text,               -- written only by the calendar-sync function
  gsynced_at    timestamptz,        -- written only by the calendar-sync function
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists goals_user_idx on public.goals(user_id);
create index if not exists goals_parent_idx on public.goals(parent_id);

-- ---------- Tasks: the daily tick-boxes, each under a week goal ----------
create table if not exists public.tasks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  goal_id       uuid references public.goals(id) on delete set null,
  title         text not null,
  due_date      date,
  due_time      text,
  status        text not null default 'open' check (status in ('open','done','cancelled')),
  done_at       timestamptz,
  move_count    integer not null default 0,
  history       jsonb not null default '[]'::jsonb,
  progress_note text,
  blocker       text,
  blocker_note  text,
  cancel_reason text,
  sort          integer not null default 0,
  gtask_id      text,               -- written only by the calendar-sync function
  gsynced_at    timestamptz,        -- written only by the calendar-sync function
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists tasks_user_idx on public.tasks(user_id);
create index if not exists tasks_goal_idx on public.tasks(goal_id);

-- ---------- Your numbers: one version per change, never overwritten by a life event ----------
create table if not exists public.numbers_versions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  effective_from date not null,
  data           jsonb not null default '{}'::jsonb,
  reason         text,
  life_event_id  uuid,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists numbers_user_idx on public.numbers_versions(user_id);

-- ---------- Life events: lost job, new baby... ----------
create table if not exists public.life_events (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind          text not null,
  start_date    date not null,
  end_date      date,
  temporary     boolean not null default false,
  changes       jsonb not null default '{}'::jsonb,
  choice        text,
  choice_detail jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists life_user_idx on public.life_events(user_id);

-- ---------- Weekly reviews ----------
create table if not exists public.weekly_reviews (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_start  date not null,
  summary     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists reviews_user_idx on public.weekly_reviews(user_id);

-- ---------- Settings (one row per user) ----------
create table if not exists public.user_settings (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  tz          text not null default 'Africa/Harare',
  data        jsonb not null default '{}'::jsonb,
  today_events jsonb,               -- today's calendar events, written by calendar-sync
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- Phone push addresses (for lock-screen reminders) ----------
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  last_error  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- PRIVATE: Google keys and reminder log. No app access at all. ----------
create table if not exists public.google_tokens (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  tasklist_id   text,
  updated_at    timestamptz not null default now()
);
create table if not exists public.notification_log (
  user_id  uuid not null references auth.users(id) on delete cascade,
  key      text not null,
  sent_at  timestamptz not null default now(),
  primary key (user_id, key)
);

-- ============================================================
-- SECURITY: row level security on every table
-- ============================================================
do $$
declare t text;
begin
  foreach t in array array['goals','tasks','numbers_versions','life_events','weekly_reviews','user_settings','push_subscriptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    -- Only the signed-in owner can read or change their own rows
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Private tables: RLS on and NO policies = the app can never read them.
-- Only the server functions (service role) can.
alter table public.google_tokens enable row level security;
alter table public.notification_log enable row level security;
revoke all on public.google_tokens from anon, authenticated;
revoke all on public.notification_log from anon, authenticated;

-- ============================================================
-- CHECK: should list 9 tables, all with rls_on = true
-- ============================================================
select c.relname as table_name, c.relrowsecurity as rls_on,
       (select count(*) from pg_policies p where p.schemaname='public' and p.tablename=c.relname) as policies
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and c.relname in ('goals','tasks','numbers_versions','life_events','weekly_reviews','user_settings','push_subscriptions','google_tokens','notification_log')
order by 1;
