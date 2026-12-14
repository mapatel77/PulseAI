/**
 * Chat Context
 *
 * Owns the persisted chat workflow shared by the chat screen and the sidebar:
 * - Bootstraps the signed-in user's main thread and history
 * - Switches between main chat / side chats
 * - Creates and deletes side chats
 * - Saves every user and agent message to Supabase
 */

import { showToast } from '@/context/ToastContext';
import * as chatService from '@/lib/chatService';
import { getApiUrl } from '@/lib/services';
import { ChatMessage, ChatThread } from '@/types';
import axios from 'axios';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

interface ChatContextValue {
  /** Signed-in user's email, or null when there is no session */
  email: string | null;
  /** Main chat plus side chats, most recently active first */
  threads: ChatThread[];
  /** Currently selected thread id */
  activeThreadId: string | null;
  /** The selected thread object */
  activeThread: ChatThread | null;
  /** Messages for the selected thread */
  messages: ChatMessage[];
  /** True while the initial session/thread/history load is running */
  isBootstrapping: boolean;
  /** True while a thread's history is being fetched */
  isLoadingMessages: boolean;
  /** True while an agent reply is pending */
  isSending: boolean;
  /** Thread id that is waiting on the agent, if any */
  sendingThreadId: string | null;
  selectThread: (threadId: string) => Promise<void>;
  startNewSideChat: () => Promise<ChatThread | null>;
  deleteSideChat: (threadId: string) => Promise<void>;
  clearAllSideChats: () => Promise<void>;
  clearActiveMessages: () => Promise<void>;
  sendMessage: (text: string) => Promise<void>;
  refreshThreads: () => Promise<void>;
}

const ChatContext = createContext<ChatContextValue | undefined>(undefined);

const formatNow = () =>
  new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export const ChatProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [email, setEmail] = useState<string | null>(null);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [sendingThreadId, setSendingThreadId] = useState<string | null>(null);

  // Refs keep async callbacks reading the latest values without re-creating them.
  const emailRef = useRef<string | null>(null);
  const threadsRef = useRef<ChatThread[]>([]);
  const activeThreadIdRef = useRef<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const sendingThreadIdRef = useRef<string | null>(null);
  const loadRequestRef = useRef(0);
  const creatingSideChatRef = useRef(false);

  useEffect(() => {
    emailRef.current = email;
  }, [email]);

  useEffect(() => {
    threadsRef.current = threads;
  }, [threads]);

  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const refreshThreads = useCallback(async () => {
    const userEmail = emailRef.current;
    if (!userEmail) return;
    const list = await chatService.listThreads(userEmail);
    setThreads(list);
  }, []);

  const loadMessages = useCallback(async (threadId: string) => {
    const requestId = ++loadRequestRef.current;
    setIsLoadingMessages(true);

    try {
      const loaded = await chatService.fetchMessages(threadId);
      if (loadRequestRef.current === requestId) {
        messagesRef.current = loaded;
        setMessages(loaded);
      }
    } catch (error) {
      console.warn('[chat] Failed to load messages:', error);
      if (loadRequestRef.current === requestId) {
        showToast('Could not load messages');
      }
    } finally {
      if (loadRequestRef.current === requestId) {
        setIsLoadingMessages(false);
      }
    }
  }, []);

  // Initial bootstrap: resolve session, ensure main thread, load history.
  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const sessionEmail = await chatService.getSessionEmail();

        if (!mounted) return;
        if (!sessionEmail) {
          setIsBootstrapping(false);
          return;
        }

        emailRef.current = sessionEmail;
        setEmail(sessionEmail);

        const mainThreadId = await chatService.ensureMainThread(sessionEmail);
        const list = await chatService.listThreads(sessionEmail);

        if (!mounted) return;

        const initialId =
          list.find((thread) => thread.id === mainThreadId)?.id ?? list[0]?.id ?? mainThreadId;

        threadsRef.current = list;
        setThreads(list);
        activeThreadIdRef.current = initialId;
        setActiveThreadId(initialId);

        const loaded = await chatService.fetchMessages(initialId);

        if (!mounted) return;
        messagesRef.current = loaded;
        setMessages(loaded);
      } catch (error) {
        console.warn('[chat] Bootstrap failed:', error);
        if (mounted) {
          showToast('Could not load chat history');
        }
      } finally {
        if (mounted) {
          setIsBootstrapping(false);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const selectThread = useCallback(
    async (threadId: string) => {
      if (!threadId) return;

      if (threadId === activeThreadIdRef.current) {
        if (messagesRef.current.length === 0) {
          await loadMessages(threadId);
        }
        return;
      }

      activeThreadIdRef.current = threadId;
      setActiveThreadId(threadId);
      messagesRef.current = [];
      setMessages([]);
      await loadMessages(threadId);
    },
    [loadMessages]
  );

  const startNewSideChat = useCallback(async (): Promise<ChatThread | null> => {
    const userEmail = emailRef.current;
    if (!userEmail) {
      showToast('Sign in to start a chat');
      return null;
    }

    if (creatingSideChatRef.current) return null;
    creatingSideChatRef.current = true;

    try {
      const thread = await chatService.createSideChat(userEmail);

      threadsRef.current = [thread, ...threadsRef.current];
      setThreads(threadsRef.current);

      loadRequestRef.current += 1;
      activeThreadIdRef.current = thread.id;
      setActiveThreadId(thread.id);
      messagesRef.current = [];
      setMessages([]);
      setIsLoadingMessages(false);

      return thread;
    } catch (error) {
      console.warn('[chat] Failed to create side chat:', error);
      showToast('Could not create chat');
      return null;
    } finally {
      creatingSideChatRef.current = false;
    }
  }, []);

  const deleteSideChat = useCallback(
    async (threadId: string) => {
      const target = threadsRef.current.find((thread) => thread.id === threadId);
      if (!target || target.isMain) return;

      try {
        await chatService.deleteThread(threadId);

        const remaining = threadsRef.current.filter((thread) => thread.id !== threadId);
        threadsRef.current = remaining;
        setThreads(remaining);

        if (activeThreadIdRef.current === threadId) {
          const mainThread = remaining.find((thread) => thread.isMain);
          if (mainThread) {
            await selectThread(mainThread.id);
          } else {
            activeThreadIdRef.current = null;
            setActiveThreadId(null);
            messagesRef.current = [];
            setMessages([]);
          }
        }
      } catch (error) {
        console.warn('[chat] Failed to delete side chat:', error);
        showToast('Could not delete chat');
      }
    },
    [selectThread]
  );

  const clearAllSideChats = useCallback(async () => {
    const userEmail = emailRef.current;
    if (!userEmail) return;

    try {
      await chatService.deleteAllSideChats(userEmail);

      const remaining = threadsRef.current.filter((thread) => thread.isMain);
      threadsRef.current = remaining;
      setThreads(remaining);

      const mainThread = remaining.find((thread) => thread.isMain);
      if (mainThread && activeThreadIdRef.current !== mainThread.id) {
        await selectThread(mainThread.id);
      } else if (!mainThread) {
        activeThreadIdRef.current = null;
        setActiveThreadId(null);
        messagesRef.current = [];
        setMessages([]);
      }

      showToast('Side chats cleared');
    } catch (error) {
      console.warn('[chat] Failed to clear side chats:', error);
      showToast('Could not clear side chats');
    }
  }, [selectThread]);

  const clearActiveMessages = useCallback(async () => {
    const threadId = activeThreadIdRef.current;
    if (!threadId) return;

    try {
      await chatService.clearMessages(threadId);
      messagesRef.current = [];
      setMessages([]);
      showToast('Conversation cleared');
    } catch (error) {
      console.warn('[chat] Failed to clear messages:', error);
      showToast('Could not clear conversation');
    }
  }, []);

  const sendMessage = useCallback(async (rawText: string) => {
    const text = rawText.trim();
    const userEmail = emailRef.current;

    if (!text || !userEmail) return;
    if (sendingThreadIdRef.current) return;

    let threadId = activeThreadIdRef.current;

    if (!threadId) {
      try {
        threadId = await chatService.ensureMainThread(userEmail);
        activeThreadIdRef.current = threadId;
        setActiveThreadId(threadId);
      } catch (error) {
        console.warn('[chat] Failed to create main thread:', error);
        showToast('Could not start conversation');
        return;
      }
    }

    sendingThreadIdRef.current = threadId;
    setSendingThreadId(threadId);

    const tempMessage: ChatMessage = {
      id: `temp-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: formatNow(),
    };

    const conversation = [...messagesRef.current, tempMessage];
    messagesRef.current = conversation;
    setMessages(conversation);

    try {
      // 1. Persist the user's message.
      const savedUser = await chatService.saveMessage(threadId, userEmail, 'user', text);

      if (activeThreadIdRef.current === threadId) {
        const next = messagesRef.current.map((message) =>
          message.id === tempMessage.id ? savedUser : message
        );
        messagesRef.current = next;
        setMessages(next);
      }

      const currentThread = threadsRef.current.find((thread) => thread.id === threadId);
      if (
        currentThread &&
        !currentThread.isMain &&
        (!currentThread.title || currentThread.title === 'New chat')
      ) {
        await chatService.updateThreadTitle(threadId, chatService.buildThreadTitle(text));
      }

      await chatService.touchThread(threadId);
      setThreads(await chatService.listThreads(userEmail));

      // 2. Ask the agent, sending the full thread history for context.
      const apiUrl = getApiUrl('/chat');
      const result = await axios.post(apiUrl, { messages: conversation, threadId });

      const output =
        typeof result.data?.output === 'string' ? result.data.output.trim() : '';

      if (!output) {
        showToast('No response received');
        return;
      }

      // 3. Persist the agent's reply.
      const savedAgent = await chatService.saveMessage(threadId, userEmail, 'agent', output);

      if (activeThreadIdRef.current === threadId) {
        const next = [...messagesRef.current, savedAgent];
        messagesRef.current = next;
        setMessages(next);
      }

      await chatService.touchThread(threadId);
      setThreads(await chatService.listThreads(userEmail));
    } catch (error) {
      console.warn('[chat] Error sending message:', error);

      if (axios.isAxiosError(error)) {
        const serverError = error.response?.data?.error;
        if (typeof serverError === 'string' && serverError.length > 0) {
          showToast(serverError);
          return;
        }
      }

      showToast('Failed to send message');
    } finally {
      if (sendingThreadIdRef.current === threadId) {
        sendingThreadIdRef.current = null;
        setSendingThreadId(null);
      }
    }
  }, []);

  const activeThread = threads.find((thread) => thread.id === activeThreadId) ?? null;

  const value: ChatContextValue = {
    email,
    threads,
    activeThreadId,
    activeThread,
    messages,
    isBootstrapping,
    isLoadingMessages,
    isSending: sendingThreadId !== null,
    sendingThreadId,
    selectThread,
    startNewSideChat,
    deleteSideChat,
    clearAllSideChats,
    clearActiveMessages,
    sendMessage,
    refreshThreads,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
};

export const useChat = (): ChatContextValue => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};
