-- Event scout + GitHub coach. Run once in Supabase > SQL Editor. Safe to re-run.

create table if not exists public.event_items (
  id bigint generated always as identity primary key,
  url text not null unique,
  title text not null,
  kind text not null default 'meetup',          -- hackathon | meetup
  source text,
  organiser text,
  starts_at timestamptz,
  ends_at timestamptz,
  online boolean not null default false,
  location text,
  prize text,
  tags text[] not null default '{}',
  score int not null default 0,
  image_url text,
  created_at timestamptz not null default now()
);
create index if not exists event_items_starts on public.event_items (starts_at);

create table if not exists public.github_tips (
  id bigint generated always as identity primary key,
  week date not null,
  rank int not null,
  repo text,
  tip text not null,
  detail text,
  kind text not null default 'tidy',            -- tidy | portfolio | activity | profile
  link text,
  created_at timestamptz not null default now()
);
create index if not exists github_tips_week on public.github_tips (week);

create table if not exists public.github_stats (
  week date primary key,
  repos int not null default 0,
  commits_7d int not null default 0,
  active_days_7d int not null default 0,
  stars int not null default 0,
  followers int not null default 0,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['event_items','github_tips','github_stats'] loop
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
