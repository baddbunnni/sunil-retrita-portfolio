-- Phase 2, step 2: tailored CVs. Run after 002_cv.sql (safe to run again).

alter table public.job_items add column if not exists description text;

create table if not exists public.tailored_cvs (
  id bigint generated always as identity primary key,
  job_id bigint not null unique references public.job_items (id) on delete cascade,
  markdown text not null,
  model text,
  created_at timestamptz not null default now()
);
alter table public.tailored_cvs enable row level security;
alter table public.tailored_cvs force row level security;
revoke all on public.tailored_cvs from anon, authenticated;
grant select on public.tailored_cvs to authenticated;
grant select, insert, update, delete on public.tailored_cvs to service_role;
grant usage, select on all sequences in schema public to service_role;
drop policy if exists "admin can read" on public.tailored_cvs;
create policy "admin can read" on public.tailored_cvs for select to authenticated using ((select private.is_admin()));
