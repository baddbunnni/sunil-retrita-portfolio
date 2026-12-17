-- Agents admin: database tables and security rules.
-- Paste this whole file into Supabase > SQL Editor > New query, then press Run.
-- It is safe to run again: it only creates what is missing and re-applies the rules.
--
-- How access works
--   * The website reads data as you, signed in with password + authenticator code.
--     Row Level Security only lets a session through when its token says "aal2"
--     (the authenticator step was done) AND the user is in private.admin_users.
--   * The Python agents write with the secret (service_role) key, which lives only
--     in GitHub Actions secrets. Nothing else can write.
--   * The anon/publishable key can read nothing.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists private.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table private.admin_users enable row level security;

-- You are the only user (sign-ups are off), so this adds you as the admin.
-- If you ever add another user by mistake, they still can't read anything
-- unless their id is in this table.
insert into private.admin_users (user_id)
select id from auth.users
on conflict do nothing;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
     and exists (select 1 from private.admin_users a where a.user_id = (select auth.uid()));
$$;
revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

-- ---------------------------------------------------------------- tables

create table if not exists public.agent_runs (
  id bigint generated always as identity primary key,
  agent text not null,
  status text not null check (status in ('running', 'done', 'error')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  summary text,
  items_found integer not null default 0,
  error text
);
create index if not exists agent_runs_agent_started on public.agent_runs (agent, started_at desc);

create table if not exists public.priorities (
  id bigint generated always as identity primary key,
  for_date date not null,
  rank smallint not null,
  title text not null,
  detail text,
  source text,
  link text,
  unique (for_date, rank)
);

create table if not exists public.sneaker_drops (
  id bigint generated always as identity primary key,
  source_key text not null unique,
  name text not null,
  brand text not null,
  collab boolean not null default false,
  favourite boolean not null default false,
  release_date date not null,
  release_time text,
  price text,
  method text not null default 'unknown',   -- draw | raffle | fcfs | unknown
  retailers jsonb not null default '[]',    -- [{"name": "...", "url": "...", "method": "..."}]
  sizes jsonb,                              -- {"42": true, "42.5": false}; null = not known
  image_url text,
  source text,
  url text,
  alerted_new boolean not null default false,
  alerted_soon boolean not null default false,
  updated_at timestamptz not null default now()
);
create index if not exists sneaker_drops_date on public.sneaker_drops (release_date);

create table if not exists public.news_items (
  id bigint generated always as identity primary key,
  url text not null unique,
  title text not null,
  source text,
  summary text,
  published_at timestamptz,
  tags text[] not null default '{}',
  score integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists news_items_published on public.news_items (published_at desc);

create table if not exists public.trend_items (
  id bigint generated always as identity primary key,
  week date not null,
  topic text not null,
  score numeric not null default 0,
  change_pct numeric,
  series jsonb not null default '[]',
  notes text,
  unique (week, topic)
);

create table if not exists public.job_items (
  id bigint generated always as identity primary key,
  url text not null unique,
  title text not null,
  company text,
  location text,
  salary text,
  posted_at timestamptz,
  score integer not null default 0,
  reasons text[] not null default '{}',
  tags text[] not null default '{}',
  source text,
  created_at timestamptz not null default now()
);
create index if not exists job_items_score on public.job_items (score desc);

-- ---------------------------------------------------------------- security

do $$
declare t text;
begin
  foreach t in array array['agent_runs','priorities','sneaker_drops','news_items','trend_items','job_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('drop policy if exists "admin can read" on public.%I', t);
    execute format('create policy "admin can read" on public.%I for select to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;

grant usage, select on all sequences in schema public to service_role;

-- Keep the database small on the free plan: old rows are removed by the
-- Chief of Staff agent (news and jobs after 60 days, runs after 30 days).
