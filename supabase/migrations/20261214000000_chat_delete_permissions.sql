-- Fix: "permission denied for table chat_messages" (Postgres code 42501)
-- when deleting a side chat / clearing a conversation.
--
-- Two separate things must allow a DELETE from the client:
--   1. the table-level GRANT for the `authenticated` role, and
--   2. a Row Level Security policy covering DELETE.
-- Missing (1) raises 42501; missing (2) silently deletes 0 rows (chat comes back
-- on reload), so both are handled here.
--
-- Run in the Supabase SQL editor, or with `supabase db push` when the project
-- is linked. Safe to re-run.

-- 1. Table privileges for the signed-in role (PostgREST connects as authenticated).
grant select, insert, update, delete
on table public.chat_messages, public.chat_threads
to authenticated;

-- 2. Ownership-scoped DELETE policies (idempotent).
drop policy if exists "chat_messages_delete_own" on public.chat_messages;
create policy "chat_messages_delete_own"
on public.chat_messages
for delete
to authenticated
using (lower(user_email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "chat_threads_delete_own" on public.chat_threads;
create policy "chat_threads_delete_own"
on public.chat_threads
for delete
to authenticated
using (lower(user_email) = lower(auth.jwt() ->> 'email'));
