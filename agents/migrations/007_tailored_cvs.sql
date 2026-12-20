-- Tailored CVs: your CV rewritten for a chosen job by the free Gemini API, saved as Word files
-- in a private bucket. Run once in Supabase > SQL Editor, after 006. Safe to re-run.

-- The job scout keeps each role's description so the tailor knows what the job asks for.
alter table public.job_items add column if not exists description text;

-- One tailored CV per job. You request one from the Jobs page; the tailor agent fills it in.
create table if not exists public.tailored_cvs (
  id bigint generated always as identity primary key,
  job_url text not null unique check (char_length(job_url) <= 600),
  title text check (char_length(title) <= 300),
  company text check (char_length(company) <= 200),
  status text not null default 'requested' check (status in ('requested', 'done', 'error')),
  file_name text,          -- in the private "tailored" bucket
  notes text,              -- what the tailor changed, in a sentence or two
  model text,
  error text,
  requested_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.tailored_cvs enable row level security;
alter table public.tailored_cvs force row level security;
revoke all on public.tailored_cvs from anon, authenticated;
grant select, delete on public.tailored_cvs to authenticated;
grant insert (job_url, title, company, status) on public.tailored_cvs to authenticated;
grant select, insert, update, delete on public.tailored_cvs to service_role;
grant usage, select on all sequences in schema public to service_role;
drop policy if exists "admin can read" on public.tailored_cvs;
create policy "admin can read" on public.tailored_cvs for select to authenticated using ((select private.is_admin()));
drop policy if exists "admin can request" on public.tailored_cvs;
create policy "admin can request" on public.tailored_cvs for insert to authenticated
  with check ((select private.is_admin()) and status = 'requested');
drop policy if exists "admin can remove" on public.tailored_cvs;
create policy "admin can remove" on public.tailored_cvs for delete to authenticated using ((select private.is_admin()));

-- Private bucket for the Word files. Only your verified session can download or delete them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tailored', 'tailored', false, 5242880, array['application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict (id) do update set public = false;
drop policy if exists "admin reads tailored" on storage.objects;
drop policy if exists "admin deletes tailored" on storage.objects;
create policy "admin reads tailored" on storage.objects for select to authenticated using (bucket_id = 'tailored' and (select private.is_admin()));
create policy "admin deletes tailored" on storage.objects for delete to authenticated using (bucket_id = 'tailored' and (select private.is_admin()));
