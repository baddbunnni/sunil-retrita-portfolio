-- Phase 2, step 1: your CV for the job scout.
-- Paste into Supabase > SQL Editor and press Run (safe to run again).

-- A private storage bucket for your CV. Only your verified admin session can
-- upload or read it; the agents read it with the secret key.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cv', 'cv', false, 5242880,
        array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain'])
on conflict (id) do update set public = false;

drop policy if exists "admin reads cv" on storage.objects;
drop policy if exists "admin uploads cv" on storage.objects;
drop policy if exists "admin updates cv" on storage.objects;
drop policy if exists "admin deletes cv" on storage.objects;
create policy "admin reads cv" on storage.objects for select to authenticated using (bucket_id = 'cv' and (select private.is_admin()));
create policy "admin uploads cv" on storage.objects for insert to authenticated with check (bucket_id = 'cv' and (select private.is_admin()));
create policy "admin updates cv" on storage.objects for update to authenticated using (bucket_id = 'cv' and (select private.is_admin()));
create policy "admin deletes cv" on storage.objects for delete to authenticated using (bucket_id = 'cv' and (select private.is_admin()));

-- What the job scout read from your CV (text stays in your private database).
create table if not exists public.profile (
  id smallint primary key default 1 check (id = 1),
  cv_name text,
  cv_updated_at timestamptz,
  cv_text text,
  skills text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.profile enable row level security;
alter table public.profile force row level security;
revoke all on public.profile from anon, authenticated;
grant select on public.profile to authenticated;
grant select, insert, update, delete on public.profile to service_role;
drop policy if exists "admin can read" on public.profile;
create policy "admin can read" on public.profile for select to authenticated using ((select private.is_admin()));

-- Start the job list fresh so roles found before the language filter disappear.
delete from public.job_items;
