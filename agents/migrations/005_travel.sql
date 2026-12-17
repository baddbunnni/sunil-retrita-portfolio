-- Travel agent: cheap return flights from Birmingham. Run once in Supabase > SQL Editor. Safe to re-run.

create table if not exists public.travel_deals (
  id bigint generated always as identity primary key,
  deal_key text not null unique,               -- origin-destination-depart-return
  origin text not null,
  destination text not null,
  city text,
  country text,
  depart_at timestamptz not null,
  return_at timestamptz,
  nights int,
  price numeric not null,                      -- GBP, return, per person
  airline text,
  transfers int not null default 0,
  link text,
  seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists travel_deals_price on public.travel_deals (price);

-- Your search settings: one row, edited from the admin Settings page.
create table if not exists public.travel_prefs (
  id int primary key default 1 check (id = 1),
  max_price int not null default 100 check (max_price between 10 and 2000),
  date_from date,
  date_to date,
  destinations text[] not null default '{}',   -- IATA city codes; empty = anywhere in Europe
  min_nights int not null default 0 check (min_nights between 0 and 30),
  max_nights int not null default 4 check (max_nights between 0 and 30),
  direct_only boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.travel_prefs (id) values (1) on conflict (id) do nothing;

do $$
declare t text;
begin
  foreach t in array array['travel_deals','travel_prefs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('drop policy if exists "admin can read" on public.%I', t);
    execute format('create policy "admin can read" on public.%I for select to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;

-- Only the verified admin can change the search settings (the single row, nothing else).
grant update (max_price, date_from, date_to, destinations, min_nights, max_nights, direct_only, updated_at) on public.travel_prefs to authenticated;
drop policy if exists "admin can update" on public.travel_prefs;
create policy "admin can update" on public.travel_prefs for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()) and id = 1);
grant usage, select on all sequences in schema public to service_role;
