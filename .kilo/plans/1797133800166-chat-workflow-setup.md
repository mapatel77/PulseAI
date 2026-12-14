# Chat Workflow Setup Plan

## Overview
Implement persistent chat history, side chat management, and thread-based message storage using Supabase tables `chat_threads` and `chat_messages`.

## Current State & Gaps
- Messages exist only in local component state (no Supabase persistence)
- `threadId` state in ChatScreen is initialized but never populated from DB
- Side chats use mock data (`SIDE_CHATS`) with no backend integration
- `CreateNewThread` exists in `chatHistroy.ts` but is not used to load messages
- No `chat_messages` table CRUD operations

## Database Schema (Supabase)
### `chat_threads` table
| Column | Type | Description |
|---|---|---|
| `id` | UUID (primary key) | Thread identifier |
| `user_email` | TEXT | Associated user's email |
| `type` | TEXT | `'main'` \| `'side'` |
| `title` | TEXT | Thread title/name |
| `created_at` | TIMESTAMP | Creation timestamp |

### `chat_messages` table
| Column | Type | Description |
|---|---|---|
| `id` | UUID (primary key) | Message identifier |
| `thread_id` | UUID | References `chat_threads.id` |
| `user_email` | TEXT | Associated user's email |
| `sender` | TEXT | `'user'` \| `'agent'` \| `'system'` |
| `text` | TEXT | Message content |
| `timestamp` | TIMESTAMP | Message timestamp |

## Implementation Tasks

### 1. Update `src/lib/services/chatHistroy.ts`
- Add `CreateSideChat(userEmail, title)` - creates a `'side'` type thread
- Add `GetThreadMessages(threadId, userEmail)` - fetches messages for a thread
- Add `SaveMessage(threadId, userEmail, sender, text)` - inserts message into `chat_messages`
- Add `DeleteSideChat(threadId, userEmail)` - deletes thread and its messages

### 2. Update `src/app/(tabs)/chat.tsx`
- On mount, detect if threadId is provided or fetch latest/main thread
- Load messages from `GetThreadMessages` on screen mount
- Update `handleSend` to save message to `chat_messages` with threadId
- Pass threadId to message objects when saving

### 3. Update `src/components/common/SidebarDrawer.tsx`
- Replace `SIDE_CHATS` mock data with real data from `chat_threads` table (type='side')
- Add functionality to create new side chat (persists to DB)
- Add functionality to delete side chat (removes from DB)
- Filter/side chat list should reflect DB state

### 4. Update `src/app/index.tsx`
- After sign-in, ensure a 'main' thread exists for the user (create if not exists)
- Navigate to chat with main thread context

### 5. Type Updates (`src/types/index.ts`)
- Add `ChatThread` interface with `id`, `user_email`, `type`, `title`, `created_at`
- No changes needed to `ChatMessage` - already has required fields

## Data Flow

### Main Chat Flow
1. User signs in → main thread `<userEmail>-main` created in `chat_threads`
2. ChatScreen mounts → fetches latest/main thread → loads messages from `chat_messages` where `thread_id` matches
3. User sends message → `SaveMessage` inserts into `chat_messages` with `threadId = 'userEmail-main'`
4. AI response also saved via `SaveMessage` with `sender: 'agent'`

### Side Chat Flow
1. User creates new side chat → `CreateSideChat` inserts new row with `type='side'` and unique title
2. New thread ID returned → ChatScreen navigates to thread, loads messages
3. Messages sent → saved with the side chat's threadId
4. User deletes side chat → `DeleteSideChat` removes thread and all associated messages

### Thread/Message Selection
- Sidebar drawer selects a chat → provides threadId to ChatScreen
- ChatScreen uses `GetThreadMessages` to populate messages state
- All messages persist to `chat_messages` with their threadId

## Risks & Edge Cases
- **Thread naming**: Main thread named `<userEmail>-main`; side chats need unique titles
- **Concurrent access**: Ensure thread creation is idempotent (don't create duplicate main threads)
- **Message ordering**: `chat_messages` should be ordered by `timestamp` ascending
- **Delete cascading**: Deleting a side chat thread should also delete its messages
- **Auth state**: Thread operations must verify `user_email` matches authenticated user

## Validation
- After sign-in, verify main thread exists in `chat_threads`
- Send a message → verify it appears in `chat_messages` with correct `threadId`
- Create side chat → verify new thread appears in sidebar with DB data
- Delete side chat → verify thread and messages removed from DB
- Load app → messages persist across reloads (not just local state)