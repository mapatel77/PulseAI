/**
 * Chat Tab Screen ('/(tabs)/chat')
 *
 * Minimalist, clean conversational companion UI backed by persisted threads:
 * - Scrollable message thread restored from Supabase
 * - Floating prompt bar (+ attachment, input box, voice mic, send action)
 * - Every user/agent message is saved through the ChatContext
 */

import { ChatBrowserPreview } from '@/components/ChatBrowserPreview';
import { Colors } from '@/constants/colors';
import { useChat } from '@/context/ChatContext';
import { showToast } from '@/context/ToastContext';
import {
  Add01Icon,
  Mic01Icon,
  SentIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react-native';
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ChatScreen() {
  const {
    messages,
    activeThreadId,
    activeBrowserPreview,
    isBootstrapping,
    isLoadingMessages,
    sendingThreadId,
    sendMessage,
    closeBrowserPreview,
  } = useChat();

  const [inputText, setInputText] = useState('');
  const scrollViewRef = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();

  // Calculate header height offset for iOS KeyboardAvoidingView (SafeAreaView top + AppHeader height)
  const headerOffset = Platform.OS === 'ios' ? insets.top + 98 : 0;
  const isBusy = sendingThreadId !== null;
  const showTyping = sendingThreadId !== null && sendingThreadId === activeThreadId;
  const isLoading = isBootstrapping || isLoadingMessages;

  useEffect(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, [messages, showTyping]);

  // Scroll to bottom when keyboard appears
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const sub = Keyboard.addListener(showEvent, () => {
      setTimeout(() => {
        scrollViewRef.current?.scrollToEnd({ animated: true });
      }, 100);
    });
    return () => sub.remove();
  }, []);

  const handleSend = async () => {
    const text = inputText.trim();
    if (!text || isBusy || isLoading) return;

    setInputText('');
    await sendMessage(text);
  };

  // The inline browser preview is attached below the latest agent reply.
  const lastAgentIndex = messages.reduce(
    (last, msg, index) => (msg.sender === 'agent' ? index : last),
    -1
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={headerOffset}>
      <View style={styles.content}>
        {/* Scrollable Messages Thread */}
        <ScrollView
          ref={scrollViewRef}
          style={styles.scrollArea}
          contentContainerStyle={styles.scrollContent}
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
            <View style={styles.scrollInner}>
              {isLoading ? (
                <View style={styles.loadingState}>
                  <ActivityIndicator color={Colors.primary} />
                </View>
              ) : messages.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>Start a conversation</Text>
                  <Text style={styles.emptySubtitle}>
                    Ask about a goal, habit, or routine you’d like to work on or automate.
                  </Text>
                </View>
              ) : (
                <>
                  {/* Centered Date Badge */}
                  <View style={styles.dateBadgeContainer}>
                    <View style={styles.dateBadge}>
                      <Text style={styles.dateBadgeText}>Today</Text>
                    </View>
                  </View>

                  {/* Messages */}
                  {messages.map((msg, index) => {
                    const isUser = msg.sender === 'user';
                    return (
                      <Fragment key={msg.id}>
                        <TouchableOpacity
                          activeOpacity={0.8}
                          onPress={() => showToast(msg.text)}
                          style={[
                            styles.messageRow,
                            isUser ? styles.userMessageRow : styles.agentMessageRow,
                          ]}>
                          <View
                            style={[
                              styles.bubble,
                              isUser ? styles.userBubble : styles.agentBubble,
                            ]}>
                            <Text
                              style={[
                                styles.bubbleText,
                                isUser ? styles.userBubbleText : styles.agentBubbleText,
                              ]}>
                              {msg.text}
                            </Text>
                          </View>
                        </TouchableOpacity>

                        {index === lastAgentIndex && activeBrowserPreview ? (
                          <View style={styles.browserPreviewRow}>
                            <ChatBrowserPreview
                              browserPreview={activeBrowserPreview}
                              onClose={() => {
                                void closeBrowserPreview();
                              }}
                            />
                          </View>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </>
              )}

              {/* Typing Indicator */}
              {showTyping && (
                <View style={[styles.messageRow, styles.agentMessageRow]}>
                  <View style={[styles.bubble, styles.agentBubble]}>
                    <Text style={[styles.bubbleText, styles.agentBubbleText]}>Thinking…</Text>
                  </View>
                </View>
              )}
            </View>
          </TouchableWithoutFeedback>
        </ScrollView>

        {/* Floating Input Pill */}
        <View style={styles.inputWrapper}>
          <View style={styles.inputBar}>
            {/* Plus Attach Button */}
            <TouchableOpacity
              style={styles.circleBtn}
              onPress={() => showToast('Attach file')}
              activeOpacity={0.7}>
              <HugeiconsIcon icon={Add01Icon} size={20} color={Colors.iconDark} strokeWidth={2.2} />
            </TouchableOpacity>

            {/* Prompt Text Input */}
            <TextInput
              style={styles.textInput}
              value={inputText}
              onChangeText={setInputText}
              onFocus={() => {
                setTimeout(() => {
                  scrollViewRef.current?.scrollToEnd({ animated: true });
                }, 100);
              }}
              placeholder="Type a message"
              placeholderTextColor={Colors.iconMuted}
              returnKeyType="send"
              onSubmitEditing={handleSend}
            />

            {/* Right Action: Voice or Send */}
            {inputText.trim().length > 0 ? (
              <TouchableOpacity
                style={[styles.circleBtn, styles.sendBtn, (isBusy || isLoading) && styles.sendBtnDisabled]}
                onPress={handleSend}
                disabled={isBusy || isLoading}
                activeOpacity={0.8}>
                <HugeiconsIcon icon={SentIcon} size={18} color={Colors.white} strokeWidth={2.4} />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.circleBtn}
                onPress={() => showToast('Voice input')}
                activeOpacity={0.7}>
                <HugeiconsIcon icon={Mic01Icon} size={20} color={Colors.iconDark} strokeWidth={2} />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
    flexGrow: 1,
  },
  scrollInner: {
    flexGrow: 1,
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.iconDark,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14.5,
    lineHeight: 21,
    color: Colors.iconMuted,
    textAlign: 'center',
    maxWidth: 300,
  },
  dateBadgeContainer: {
    alignItems: 'center',
    marginVertical: 14,
  },
  dateBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  dateBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#888',
  },
  messageRow: {
    marginBottom: 12,
    width: '100%',
    flexDirection: 'row',
  },
  userMessageRow: {
    justifyContent: 'flex-end',
  },
  agentMessageRow: {
    justifyContent: 'flex-start',
  },
  browserPreviewRow: {
    width: '100%',
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
  },
  userBubble: {
    backgroundColor: Colors.chatBubbleUser,
    borderBottomRightRadius: 6,
  },
  agentBubble: {
    backgroundColor: Colors.chatBubbleAi,
    borderBottomLeftRadius: 6,
  },
  bubbleText: {
    fontSize: 15.5,
    lineHeight: 22,
    letterSpacing: -0.1,
  },
  userBubbleText: {
    color: '#3B2318',
    fontWeight: '500',
  },
  agentBubbleText: {
    color: Colors.iconDark,
    fontWeight: '400',
  },
  inputWrapper: {
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'ios' ? 12 : 10,
    paddingTop: 6,
    backgroundColor: Colors.white,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 26,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#ECEEF0',
  },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtn: {
    backgroundColor: Colors.iconDark,
  },
  sendBtnDisabled: {
    opacity: 0.5,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.iconDark,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === 'ios' ? 8 : 4,
  },
});
