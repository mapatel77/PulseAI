/**
 * Chat persistence service
 *
 * Thin Supabase data-access layer for the chat workflow:
 * - `chat_threads` holds one main thread (`type = 'main'`) plus side chats (`type = 'side'`)
 * - `chat_messages` holds every message, linked by `thread_id`
 *
 * Keeping all table/column access here makes the rest of the app independent
 * of the physical schema (e.g. `role`/`content` column names).
 */

import { supabase } from '@/lib/supabase';
import { BrowserPreview, ChatMessage, ChatThread } from '@/types';

export const MAIN_THREAD_TYPE = 'main';
export const SIDE_THREAD_TYPE = 'side';

const TITLE_MAX_LENGTH = 40;

type ThreadRow = {
  id: string;
  created_at: string;
  updated_at: string | null;
  type: string | null;
  title: string | null;
};

type MessageRow = {
  id: number | string;
  created_at: string;
  role: string | null;
  content: string | null;
};

type BrowserSessionRow = {
  session_id: string;
  preview_url: string;
  target_url: string | null;
  status: string | null;
  created_at: string;
};

/** Format a DB timestamp into the chat bubble display format (e.g. "3:35 PM"). */
export function formatTimestamp(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** Build a short thread title (first 40 characters) from a message's content. */
export function buildThreadTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New chat';
  if (clean.length <= TITLE_MAX_LENGTH) return clean;
  return clean.slice(0, TITLE_MAX_LENGTH).trimEnd();
}

function mapMessage(row: MessageRow): ChatMessage {
  const sender: ChatMessage['sender'] =
    row.role === 'agent' ? 'agent' : row.role === 'system' ? 'system' : 'user';

  return {
    id: `msg-${row.id}`,
    sender,
    text: row.content ?? '',
    timestamp: formatTimestamp(row.created_at),
  };
}

function mapBrowserPreview(row: BrowserSessionRow): BrowserPreview {
  const status: BrowserPreview['status'] =
    row.status === 'closed' ? 'closed' : row.status === 'expired' ? 'expired' : 'active';

  return {
    sessionId: row.session_id,
    previewUrl: row.preview_url,
    targetUrl: row.target_url,
    status,
    startedAt: row.created_at,
  };
}

function mapThread(row: ThreadRow, fallbackTitle: string): ChatThread {
  const storedTitle = row.title?.trim();
  const hasRealTitle = storedTitle && storedTitle !== 'New chat';

  return {
    id: row.id,
    title:
      row.type === MAIN_THREAD_TYPE
        ? 'Main chat'
        : hasRealTitle
          ? storedTitle
          : fallbackTitle || 'New chat',
    isMain: row.type === MAIN_THREAD_TYPE,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
  };
}

/** Current authenticated user's email, or null when signed out. */
export async function getSessionEmail(): Promise<string | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session?.user.email ?? null;
}

/**
 * Make sure the `users` row exists before referencing it via the
 * `chat_threads.user_email` foreign key.
 */
async function ensureUser(email: string): Promise<void> {
  const { error } = await supabase.from('users').upsert({ email }, { onConflict: 'email' });
  if (error) throw error;
}

// Deduplicate concurrent ensureMainThread calls (e.g. React StrictMode mount).
let pendingMainThread: { email: string; promise: Promise<string> } | null = null;

/**
 * Return the user's main thread id, creating it if needed.
 *
 * Legacy rows with a NULL `type` are adopted as the main thread so existing
 * conversations are not lost.
 */
export function ensureMainThread(email: string): Promise<string> {
  if (pendingMainThread?.email === email) {
    return pendingMainThread.promise;
  }

  const promise = resolveMainThread(email).finally(() => {
    if (pendingMainThread?.promise === promise) {
      pendingMainThread = null;
    }
  });

  pendingMainThread = { email, promise };
  return promise;
}

async function resolveMainThread(email: string): Promise<string> {
  const { data: existing, error } = await supabase
    .from('chat_threads')
    .select('id')
    .eq('user_email', email)
    .eq('type', MAIN_THREAD_TYPE)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (existing?.id) return existing.id;

  const { data: legacy, error: legacyError } = await supabase
    .from('chat_threads')
    .select('id')
    .eq('user_email', email)
    .is('type', null)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (legacyError) throw legacyError;

  if (legacy?.id) {
    const { error: updateError } = await supabase
      .from('chat_threads')
      .update({ type: MAIN_THREAD_TYPE })
      .eq('id', legacy.id);

    if (!updateError) return legacy.id;

    // Not fatal: if the role lacks UPDATE, create a dedicated main thread instead.
    console.warn('[chat] Could not adopt legacy thread as main:', updateError.message);
  }

  await ensureUser(email);

  const { data, error: insertError } = await supabase
    .from('chat_threads')
    .insert({ user_email: email, type: MAIN_THREAD_TYPE, title: 'Main chat' })
    .select('id')
    .single();

  if (insertError) throw insertError;
  return data.id;
}

/** All threads for the user, newest activity first, with persisted titles. */
export async function listThreads(email: string): Promise<ChatThread[]> {
  const { data, error } = await supabase
    .from('chat_threads')
    .select('id, created_at, updated_at, type, title')
    .eq('user_email', email)
    .order('updated_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (error) throw error;

  const rows = (data ?? []) as ThreadRow[];
  if (rows.length === 0) return [];

  // Fall back to the first user message for legacy rows / placeholder titles.
  const untitledSideIds = rows
    .filter((row) => {
      if (row.type === MAIN_THREAD_TYPE) return false;
      const storedTitle = row.title?.trim();
      return !storedTitle || storedTitle === 'New chat';
    })
    .map((row) => row.id);
  const previews: Record<string, string> = {};

  if (untitledSideIds.length > 0) {
    const { data: messageRows, error: messageError } = await supabase
      .from('chat_messages')
      .select('thread_id, content, created_at')
      .in('thread_id', untitledSideIds)
      .eq('role', 'user')
      .order('created_at', { ascending: true });

    if (messageError) throw messageError;

    for (const message of (messageRows ?? []) as {
      thread_id: string | null;
      content: string | null;
    }[]) {
      if (message.thread_id && message.content && !previews[message.thread_id]) {
        previews[message.thread_id] = buildThreadTitle(message.content);
      }
    }
  }

  return rows.map((row) => mapThread(row, previews[row.id]));
}

/** Create a brand-new side chat thread for the user. */
export async function createSideChat(email: string): Promise<ChatThread> {
  await ensureUser(email);

  const { data, error } = await supabase
    .from('chat_threads')
    .insert({ user_email: email, type: SIDE_THREAD_TYPE, title: 'New chat' })
    .select('id, created_at, updated_at, type, title')
    .single();

  if (error) throw error;
  return mapThread(data as ThreadRow, '');
}

/** Load every message for a thread in chronological order. */
export async function fetchMessages(threadId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('chat_messages')
    .select('id, created_at, role, content')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return ((data ?? []) as MessageRow[]).map(mapMessage);
}

/** Persist a single message and return it mapped for the UI. */
export async function saveMessage(
  threadId: string,
  email: string,
  sender: ChatMessage['sender'],
  text: string
): Promise<ChatMessage> {
  const { data, error } = await supabase
    .from('chat_messages')
    .insert({
      thread_id: threadId,
      user_email: email,
      role: sender,
      content: text,
    })
    .select('id, created_at, role, content')
    .single();

  if (error) throw error;
  return mapMessage(data as MessageRow);
}

/** Load the active live browser preview for a thread, if one exists. */
export async function fetchActiveBrowserPreview(
  threadId: string
): Promise<BrowserPreview | null> {
  const { data, error } = await supabase
    .from('browser_sessions')
    .select('session_id, preview_url, target_url, status, created_at')
    .eq('thread_id', threadId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data ? mapBrowserPreview(data as BrowserSessionRow) : null;
}

/** Persist a newly created browser preview, retiring any previous active one. */
export async function saveBrowserPreview(
  threadId: string,
  email: string,
  preview: BrowserPreview
): Promise<void> {
  const { error: retireError } = await supabase
    .from('browser_sessions')
    .update({ status: 'closed', updated_at: new Date().toISOString() })
    .eq('thread_id', threadId)
    .eq('status', 'active');

  if (retireError) throw retireError;

  const { error } = await supabase.from('browser_sessions').insert({
    thread_id: threadId,
    user_email: email,
    session_id: preview.sessionId,
    preview_url: preview.previewUrl,
    target_url: preview.targetUrl ?? null,
    status: preview.status,
    created_at: preview.startedAt,
  });

  if (error) throw error;
}

/** Mark a browser preview as closed once the user dismisses it. */
export async function closeBrowserPreview(
  threadId: string,
  sessionId: string
): Promise<void> {
  const { error } = await supabase
    .from('browser_sessions')
    .update({ status: 'closed', updated_at: new Date().toISOString() })
    .eq('thread_id', threadId)
    .eq('session_id', sessionId);

  if (error) throw error;
}

// `chat_threads` updates are best-effort: some projects only grant INSERT/SELECT.
// Each column keeps its own flag so a failure on one doesn't disable the other.
let threadTimestampWritable = true;
let threadTitleWritable = true;

/**
 * Bump a thread's `updated_at` so it sorts to the top of the sidebar.
 *
 * Best-effort: a missing UPDATE grant must not fail the whole send.
 */
export async function touchThread(threadId: string): Promise<void> {
  if (!threadTimestampWritable) return;

  const { error } = await supabase
    .from('chat_threads')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', threadId);

  if (error) {
    threadTimestampWritable = false;
    console.warn(
      '[chat] updated_at ordering disabled (missing UPDATE grant on chat_threads):',
      error.message
    );
  }
}

/**
 * Persist the short title derived from the first user message.
 * Returns true when the title was written.
 */
export async function updateThreadTitle(threadId: string, title: string): Promise<boolean> {
  if (!threadTitleWritable) return false;

  const { error } = await supabase
    .from('chat_threads')
    .update({ title })
    .eq('id', threadId);

  if (error) {
    threadTitleWritable = false;
    console.warn(
      '[chat] title saving disabled (missing UPDATE grant on chat_threads):',
      error.message
    );
    return false;
  }

  return true;
}

/** Remove all messages from a thread without deleting the thread. */
export async function clearMessages(threadId: string): Promise<void> {
  const { error } = await supabase
    .from('chat_messages')
    .delete()
    .eq('thread_id', threadId);

  if (error) throw error;
}

/**
 * Delete a thread. Messages are removed first because the foreign key does not
 * declare ON DELETE CASCADE.
 */
export async function deleteThread(threadId: string): Promise<void> {
  const { error: messageError } = await supabase
    .from('chat_messages')
    .delete()
    .eq('thread_id', threadId);

  if (messageError) throw messageError;

  const { error: browserError } = await supabase
    .from('browser_sessions')
    .delete()
    .eq('thread_id', threadId);

  // Browser preview cleanup is best-effort (table may not exist yet).
  if (browserError) {
    console.warn('[chat] Could not delete browser sessions:', browserError.message);
  }

  const { error } = await supabase
    .from('chat_threads')
    .delete()
    .eq('id', threadId);

  if (error) throw error;
}

/** Delete every side chat (and its messages) while keeping the main thread. */
export async function deleteAllSideChats(email: string): Promise<void> {
  const { data, error } = await supabase
    .from('chat_threads')
    .select('id, type')
    .eq('user_email', email);

  if (error) throw error;

  const sideIds = ((data ?? []) as { id: string; type: string | null }[])
    .filter((row) => row.type !== MAIN_THREAD_TYPE)
    .map((row) => row.id);

  if (sideIds.length === 0) return;

  const { error: messageError } = await supabase
    .from('chat_messages')
    .delete()
    .in('thread_id', sideIds);

  if (messageError) throw messageError;

  const { error: browserError } = await supabase
    .from('browser_sessions')
    .delete()
    .in('thread_id', sideIds);

  // Browser preview cleanup is best-effort (table may not exist yet).
  if (browserError) {
    console.warn('[chat] Could not delete browser sessions:', browserError.message);
  }

  const { error: threadError } = await supabase
    .from('chat_threads')
    .delete()
    .in('id', sideIds);

  if (threadError) throw threadError;
}
