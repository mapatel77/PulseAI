import { supabase } from "../supabase";

export const EnsureUserInTable = async (userEmail: string) => {
  const { error } = await supabase
    .from('users')
    .upsert({ email: userEmail })
    .select();

  if (error) throw error;
};

export type ChatThreadType = 'main' | 'side';
export type ChatMessageRole = 'user' | 'agent' | 'system';

export const CreateNewThread = async (userEmail: string, type: ChatThreadType, title?: string) => {
  await EnsureUserInTable(userEmail);

  const { data, error } = await supabase
    .from('chat_threads')
    .insert({
      user_email: userEmail,
      type: type,
    })
    .select()
    .single();

  if (error) throw error;

  return data ;
}

export const getThread = async (threadId: string, userEmail?: string) => {


  let query = supabase
    .from('chat_threads')
    .select('*')
    .eq('id', threadId);

  if (userEmail) {
    query = query.eq('user_email', userEmail);
  }

  const { data: chat_threads, error } = await query.maybeSingle();
  if (error) throw error;

  return chat_threads;

}

// Get Latest Thread now returns thread type included in the data
export const GetLatestThread = async (userEmail: string) => {
  const { data, error } = await supabase
    .from('chat_threads')
    .select('*')
    .eq('user_email', userEmail)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;

  return data;
}

// Save a message to the chat_messages table
export const SaveMessage = async (threadId: string, userEmail: string, role: ChatMessageRole, content: string) => {
  const { data, error } = await supabase
    .from('chat_messages')
    .insert({
      thread_id: threadId,
      user_email: userEmail,
      role: role,
      content: content,
      created_at: new Date().toISOString()
    })
    .select()
    .single();

  if (error) throw error;

  return data;
}

// Get all messages for a given threadId, ordered by created_at ascending
export const GetMessages = async (threadId: string, userEmail?: string) => {
  let query = supabase
    .from('chat_messages')
    .select('*')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true });

  if (userEmail) {
    query = query.eq('user_email', userEmail);
  }

  const { data, error } = await query;

  if (error) throw error;

  return data;
}

// Create a new side chat thread with type='side'
export const CreateSideChat = async (userEmail: string, title?: string) => {
  await EnsureUserInTable(userEmail);

  const { data, error } = await supabase
    .from('chat_threads')
    .insert({
      user_email: userEmail,
      type: 'side' as ChatThreadType,
    })
    .select()
    .single();

  if (error) throw error;

  return data;
}

// Delete a side chat thread and all associated messages
export const DeleteSideChat = async (threadId: string) => {
  // First, delete all associated messages from chat_messages
  const { error: msgError } = await supabase
    .from('chat_messages')
    .delete()
    .eq('thread_id', threadId);

  if (msgError) throw msgError;

  // Then, delete the thread from chat_threads
  const { error: threadError } = await supabase
    .from('chat_threads')
    .delete()
    .eq('id', threadId);

  if (threadError) throw threadError;
};