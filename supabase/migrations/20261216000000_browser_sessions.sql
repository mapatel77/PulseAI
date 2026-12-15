-- Persistent live browser previews attached to chat threads.
--
-- Stores one row per Browserbase session so the inline ChatBrowserPreview card
-- survives app reloads. Only the public preview URL and session id are stored;
-- connection secrets (connectUrl / signingKey / wsUrl) never leave the server.
--
-- Run in the Supabase SQL editor, or with `supabase db push` when the project
-- is linked. Safe to re-run.

create table if not exists public.browser_sessions (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  user_email text not null,
  session_id text not null,
  preview_url text not null,
  target_url text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists browser_sessions_thread_status_idx
  on public.browser_sessions (thread_id, status, created_at desc);

alter table public.browser_sessions enable row level security;

-- 1. Table privileges for the signed-in role (PostgREST connects as authenticated).
grant select, insert, update, delete
on table public.browser_sessions
to authenticated;

-- 2. Ownership-scoped policies keyed on the signed-in user's email.
drop policy if exists "browser_sessions_select_own" on public.browser_sessions;
create policy "browser_sessions_select_own"
on public.browser_sessions
for select
to authenticated
using (lower(user_email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "browser_sessions_insert_own" on public.browser_sessions;
create policy "browser_sessions_insert_own"
on public.browser_sessions
for insert
to authenticated
with check (lower(user_email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "browser_sessions_update_own" on public.browser_sessions;
create policy "browser_sessions_update_own"
on public.browser_sessions
for update
to authenticated
using (lower(user_email) = lower(auth.jwt() ->> 'email'))
with check (lower(user_email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "browser_sessions_delete_own" on public.browser_sessions;
create policy "browser_sessions_delete_own"
on public.browser_sessions
for delete
to authenticated
using (lower(user_email) = lower(auth.jwt() ->> 'email'));
