-- Save / Hide / Applied marks on jobs, drops, flights and events, plus flight price history.
-- Run once in Supabase > SQL Editor, after 005. Safe to re-run.

-- One mark per item. item_key is the item's stable key: job/event url, drop source_key, flight deal_key.
create table if not exists public.item_status (
  kind text not null check (kind in ('job', 'drop', 'flight', 'event')),
  item_key text not null check (char_length(item_key) <= 600),
  status text not null check (status in ('saved', 'hidden', 'applied')),
  title text check (char_length(title) <= 300),       -- kept so the job scout can learn what you skip
  company text check (char_length(company) <= 200),
  updated_at timestamptz not null default now(),
  primary key (kind, item_key)
);

-- Cheapest return fare per destination per day, so the Travel page can show price moves.
create table if not exists public.travel_prices (
  destination text not null,
  day date not null,
  city text,
  country text,
  price numeric not null,
  primary key (destination, day)
);

do $$
declare t text;
begin
  foreach t in array array['item_status','travel_prices'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
    execute format('drop policy if exists "admin can read" on public.%I', t);
    execute format('create policy "admin can read" on public.%I for select to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;

-- Only the verified admin can add, change or remove marks.
grant insert, update, delete on public.item_status to authenticated;
drop policy if exists "admin can add" on public.item_status;
create policy "admin can add" on public.item_status for insert to authenticated with check ((select private.is_admin()));
drop policy if exists "admin can change" on public.item_status;
create policy "admin can change" on public.item_status for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "admin can remove" on public.item_status;
create policy "admin can remove" on public.item_status for delete to authenticated using ((select private.is_admin()));

-- Favourite destinations: the travel agent alerts you when one of these gets cheaper.
alter table public.travel_prefs add column if not exists favourites text[] not null default '{}';
grant update (favourites) on public.travel_prefs to authenticated;
