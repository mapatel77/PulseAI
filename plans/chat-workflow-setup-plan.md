# Chat Workflow Setup Plan

## Overview
Implement persistent chat history, side chat creation/saving/deletion, and improved default chat instructions for the Muse AI Clone application.

## Current State Assessment

### What's Working:
- Main chat screen with message sending via `/api/chat` endpoint
- OpenAI Agent integration for AI responses
- Thread management via `chat_threads` Supabase table (main/side types)
- Sidebar drawer with side chats from dummy data
- Message bubbles with correct colors (user: `#E8C4B4`, AI: `#EEF0F2`)

### What's Missing:
1. **Message persistence**: Messages are only in React state, not saved to `chat_messages` table
2. **Side chat database operations**: Side chats use dummy data, not real Supabase operations
3. **No thread selection on chat load**: Chat doesn't load messages from a specific thread
4. **No delete side chat functionality**
5. **Default chat instructions could be improved**

## Affected Files & Components

### 1. `src/lib/services/chatHistroy.ts`
- Add `SaveMessage` function to persist messages to `chat_messages` table
- Add `GetMessages` function to retrieve messages for a thread
- Add `CreateSideChat` function with unique thread ID generation
- Add `DeleteSideChat` function
- Update `GetLatestThread` to properly handle main vs side threads

### 2. `src/app/api/chat+api.ts`
- Modify API handler to save incoming messages to `chat_messages` table
- Return saved message records instead of just OpenAI output
- Include threadId in response for thread tracking

### 3. `src/app/(tabs)/chat.tsx` (ChatScreen)
- Add thread ID state management (default to `<userEmail>-main`)
- Load messages from thread on component mount via `GetMessages`
- Pass threadId to API calls
- Handle side chat creation and deletion
- Improve default chat instructions display

### 4. `src/components/common/SidebarDrawer.tsx`
- Replace `SIDE_CHATS` dummy data with real database queries
- Add delete side chat capability
- Show unread counts from database

### 5. `src/constants/dummyData.ts`
- Update `SIDE_CHATS` to be populated from DB or keep as fallback
- Improve `INITIAL_CHAT_MESSAGES` with better default instructions

### 6. `src/types/index.ts`
- Add `ThreadId` type if needed
- Ensure `ChatMessage` includes `threadId` field for database persistence

## Data Flow

### Main Chat Flow:
1. On mount, determine threadId: `<userEmail>-main` or load from stored preference
2. Call `GetMessages(threadId, userEmail)` to fetch existing messages from `chat_messages` table
3. Set messages state from retrieved data (or use `INITIAL_CHAT_MESSAGES` if fresh)
4. User types and sends → `handleSend()`:
   - Create user message object with current threadId
   - Optimistically add to state
   - POST to `/api/chat` with `{ messages: conversation, threadId }`
   - API saves messages to `chat_messages` table and runs OpenAI Agent
   - Agent response added to state from API response
5. Thread selection switches messages load

### Side Chat Flow:
1. **"New Side Chat"** → `CreateSideChat(userEmail, 'side', title)` → inserts into `chat_threads`
2. Navigate to new thread → load messages from `chat_messages` for that threadId
3. Delete side chat → `DeleteSideChat(threadId)` → remove from `chat_threads` and `chat_messages`
4. Side chat list in drawer populated from `chat_threads` where `type='side'`

### Message Persistence:
- `chat_messages` table schema: `id`, `thread_id`, `user_email`, `sender`, `text`, `timestamp`
- All messages (user + agent) saved on send
- Queries filter by `thread_id` to load conversation history

## Database Schema (Supabase)

### `chat_threads` table (already exists):
- `id` (UUID, primary key)
- `user_email` (text)
- `type` (`'main' | 'side'`)
- `title` (text, optional)
- `created_at` (timestamp)

### `chat_messages` table (needs migration/create):
- `id` (UUID, primary key)
- `thread_id` (UUID, foreign key to chat_threads)
- `user_email` (text)
- `sender` (`'user' | 'agent' | 'system'`)
- `text` (text)
- `timestamp` (timestamp)

## Implementation Tasks

### Task 1: Update `chatHistroy.ts`
- [ ] Add `SaveMessage(threadId, userEmail, sender, text)` function
- [ ] Add `GetMessages(threadId, userEmail)` function  
- [ ] Add `CreateSideChat(userEmail, title)` function
- [ ] Add `DeleteSideChat(threadId)` function
- [ ] Update `GetLatestThread` to distinguish main vs side

### Task 2: Update `chat+api.ts`
- [ ] Modify POST handler to save messages to `chat_messages` table before/after agent run
- [ ] Include `threadId` in request/response
- [ ] Return saved message data

### Task 3: Update `chat.tsx` (ChatScreen)
- [ ] Add `threadId` state with default `<userEmail>-main`
- [ ] Add `useEffect` to load messages on mount via `GetMessages`
- [ ] Pass `threadId` in API POST body
- [ ] Handle side chat creation flow
- [ ] Add delete side chat confirmation
- [ ] Improve default chat instructions UI

### Task 4: Update `SidebarDrawer.tsx`
- [ ] Replace `SIDE_CHATS` useState with `GetThreads(userEmail, 'side')` call
- [ ] Add delete side chat handler prop
- [ ] Show unread dot counts from DB

### Task 5: Update `dummyData.ts`
- [ ] Improve `INITIAL_CHAT_MESSAGES` with better default instructions
- [ ] Keep `SIDE_CHATS` as fallback if DB queries fail

### Task 6: Types Update (`types/index.ts`)
- [ ] Add `threadId` to `ChatMessage` interface if not already compatible
- [ ] Ensure type safety across all changes

## Risks & Edge Cases

1. **Race conditions**: Message save vs API response - use transaction or sequential save
2. **Thread name collisions**: Ensure side chat titles are unique per user
3. **Fallback behavior**: If DB query fails, fall back to dummy data
4. **Permission policies**: Verify Supabase RLS policies allow message save/retrieval
5. **Thread ID format**: Consistent naming `<userEmail>-main` for main, UUID for side chats

## Validation Plan

1. Run app, verify main chat loads with persisted messages from DB
2. Create new side chat, verify it appears in sidebar with unique thread ID
3. Send messages in side chat, verify they appear and are saved to `chat_messages`
4. Delete side chat, verify it's removed from both `chat_threads` and `chat_messages`
5. Switch between main and side chats, verify correct message history loads
6. Test offline/fallback behavior when DB is unavailable

## Open Questions

1. Should side chat titles be user-generated or auto-generated (e.g., "Side Chat 1", "Side Chat 2")?
2. What should the default thread ID format be for main chat? (`<userEmail>-main` seems logical)
3. How should unread counts be tracked for side chats?
4. Should the API batch message saves or save individual messages?