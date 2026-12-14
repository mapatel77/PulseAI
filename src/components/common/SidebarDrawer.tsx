/**
 * SidebarDrawer Component
 *
 * Fullscreen sliding drawer interface providing session management:
 * 1. Top bar: Agent title & right arrow dismissal button
 * 2. Main Chat: Quick jump capsule back to the primary conversation
 * 3. Side Chats: Filterable list of persisted side threads with per-row delete
 * 4. Bottom Toolbar: Settings gear shortcut, search filter input, and compose new chat button
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HugeiconsIcon } from '@hugeicons/react-native';
import {
  ArrowRight01Icon,
  Delete02Icon,
  Settings01Icon,
  Search01Icon,
  Edit02Icon,
} from '@hugeicons/core-free-icons';
import { Colors } from '@/constants/colors';
import { ChatThread } from '@/types';

export interface SidebarDrawerProps {
  /** Visibility state of the drawer modal */
  visible: boolean;
  /** All persisted threads (main + side chats) */
  threads?: ChatThread[];
  /** Active chat session identifier */
  activeChatId?: string | null;
  /** Active agent name displayed in drawer header */
  agentName?: string;
  /** Callback fired to close the drawer */
  onClose: () => void;
  /** Callback fired when a thread is tapped */
  onSelectThread: (thread: ChatThread) => void;
  /** Callback fired to initiate a clean chat session */
  onNewChat: () => void;
  /** Callback fired to navigate directly to settings */
  onOpenSettings?: () => void;
  /** Callback fired to delete a single side chat */
  onDeleteThread: (thread: ChatThread) => void;
  /** Callback fired to clear all side chat topics */
  onClearSideChats?: () => void;
}

/**
 * Slide-in Session History Drawer
 */
export const SidebarDrawer: React.FC<SidebarDrawerProps> = ({
  visible,
  threads = [],
  activeChatId,
  agentName = 'Cooper',
  onClose,
  onSelectThread,
  onNewChat,
  onOpenSettings,
  onDeleteThread,
  onClearSideChats,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const mainThread = threads.find((thread) => thread.isMain) ?? null;
  const sideChats = threads.filter((thread) => !thread.isMain);

  // Filter side chat topics by active search query
  const filteredChats = sideChats.filter((chat) =>
    chat.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const confirmDelete = (chat: ChatThread) => {
    if (Platform.OS === 'web') {
      const confirmFn = (globalThis as { confirm?: (message?: string) => boolean }).confirm;
      const confirmed = typeof confirmFn === 'function'
        ? confirmFn(`Delete "${chat.title}"? This cannot be undone.`)
        : true;
      if (confirmed) onDeleteThread(chat);
      return;
    }

    Alert.alert(
      'Delete chat',
      `Delete "${chat.title}"? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDeleteThread(chat) },
      ]
    );
  };

  const confirmClearAll = () => {
    if (sideChats.length === 0) return;

    const message = `Delete all ${sideChats.length} side chat(s)? This cannot be undone.`;

    if (Platform.OS === 'web') {
      const confirmFn = (globalThis as { confirm?: (message?: string) => boolean }).confirm;
      const confirmed = typeof confirmFn === 'function' ? confirmFn(message) : true;
      if (confirmed) onClearSideChats?.();
      return;
    }

    Alert.alert('Clear side chats', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete all', style: 'destructive', onPress: () => onClearSideChats?.() },
    ]);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <View style={styles.modalContainer}>
        {/* Fullscreen white sidebar with safe area */}
        <SafeAreaView style={styles.safeContainer} edges={['top', 'bottom', 'left', 'right']}>
          {/* Top Bar: Center Name + Right Arrow Button */}
          <View style={styles.header}>
            <View style={styles.headerSideSpacer} />

            <Text style={styles.headerTitle}>{agentName}</Text>

            <TouchableOpacity
              style={styles.circleBtn}
              onPress={onClose}
              activeOpacity={0.7}
              accessibilityLabel="Close sidebar">
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                size={22}
                color={Colors.iconDark}
                strokeWidth={2.2}
              />
            </TouchableOpacity>
          </View>

          {/* Main Chat Capsule Button */}
          <View style={styles.mainChatWrapper}>
            <TouchableOpacity
              style={[
                styles.mainChatCapsule,
                mainThread && activeChatId === mainThread.id && styles.activeMainChatCapsule,
              ]}
              onPress={() => {
                if (mainThread) onSelectThread(mainThread);
                onClose();
              }}
              activeOpacity={0.8}>
              <Text style={styles.mainChatText}>Main chat</Text>
              {mainThread && activeChatId === mainThread.id && (
                <Text style={styles.activeLabel}>Active</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Thin Divider Line */}
          <View style={styles.divider} />

          {/* Side Chats Section */}
          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}>
            {/* Section Header */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeaderText}>Side chats</Text>

              <TouchableOpacity
                style={styles.trashBtn}
                onPress={confirmClearAll}
                activeOpacity={0.7}
                accessibilityLabel="Clear side chats">
                <HugeiconsIcon
                  icon={Delete02Icon}
                  size={20}
                  color={Colors.iconMuted}
                  strokeWidth={1.8}
                />
              </TouchableOpacity>
            </View>

            {/* Side Chats List */}
            {filteredChats.length === 0 ? (
              <Text style={styles.emptyText}>
                {sideChats.length === 0 ? 'No side chats yet' : 'No matching chats'}
              </Text>
            ) : (
              filteredChats.map((chat) => {
                const isActive = activeChatId === chat.id;

                return (
                  <TouchableOpacity
                    key={chat.id}
                    style={[styles.chatRow, isActive && styles.activeChatRow]}
                    onPress={() => {
                      onSelectThread(chat);
                      onClose();
                    }}
                    activeOpacity={0.7}>
                    <Text
                      style={[styles.chatRowText, isActive && styles.activeChatRowText]}
                      numberOfLines={1}>
                      {chat.title}
                    </Text>

                    <TouchableOpacity
                      style={styles.rowDeleteBtn}
                      onPress={() => confirmDelete(chat)}
                      activeOpacity={0.7}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityLabel={`Delete ${chat.title}`}>
                      <HugeiconsIcon
                        icon={Delete02Icon}
                        size={18}
                        color={Colors.iconMuted}
                        strokeWidth={1.8}
                      />
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          {/* Bottom Toolbar: Settings Gear (Left) + Search (Center) + Compose (Right) */}
          <View style={styles.bottomToolbar}>
            {/* Settings Gear Button */}
            <TouchableOpacity
              style={styles.circleBtn}
              onPress={() => {
                onClose();
                onOpenSettings?.();
              }}
              activeOpacity={0.7}
              accessibilityLabel="Settings">
              <HugeiconsIcon
                icon={Settings01Icon}
                size={22}
                color={Colors.iconDark}
                strokeWidth={2}
              />
            </TouchableOpacity>

            {/* Search Capsule Input */}
            <View style={styles.searchCapsule}>
              <HugeiconsIcon
                icon={Search01Icon}
                size={18}
                color={Colors.iconMuted}
                strokeWidth={2}
              />
              <TextInput
                style={styles.searchInput}
                placeholder="Search"
                placeholderTextColor={Colors.iconMuted}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            {/* New Chat Compose Button */}
            <TouchableOpacity
              style={styles.circleBtn}
              onPress={() => {
                onClose();
                onNewChat();
              }}
              activeOpacity={0.7}
              accessibilityLabel="New chat">
              <HugeiconsIcon
                icon={Edit02Icon}
                size={20}
                color={Colors.iconDark}
                strokeWidth={2}
              />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalContainer: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  safeContainer: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 12,
  },
  headerSideSpacer: {
    width: 48,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.iconDark,
    letterSpacing: -0.2,
  },
  circleBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F0F0F2',
    ...Platform.select({
      ios: {
        shadowColor: Colors.black,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)',
      },
    }),
  },
  mainChatWrapper: {
    paddingHorizontal: 20,
    marginTop: 8,
    marginBottom: 16,
  },
  mainChatCapsule: {
    width: '100%',
    height: 54,
    backgroundColor: Colors.tabActiveBg, // #E6E8EA
    borderRadius: 27,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  activeMainChatCapsule: {
    borderWidth: 1.5,
    borderColor: Colors.primaryBorder,
    backgroundColor: Colors.primarySubtle,
  },
  mainChatText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.iconDark,
  },
  activeLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  divider: {
    height: 1,
    backgroundColor: '#F0F0F2',
    width: '100%',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  sectionHeaderText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.iconMuted, // #8E8E93 / #9E9E9E
  },
  trashBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    fontSize: 14,
    color: Colors.iconMuted,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  activeChatRow: {
    backgroundColor: Colors.surfaceMuted,
  },
  chatRowText: {
    fontSize: 16,
    fontWeight: '400',
    color: Colors.iconDark,
    flex: 1,
    paddingRight: 10,
  },
  activeChatRowText: {
    fontWeight: '600',
  },
  rowDeleteBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
  },
  bottomToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 12 : 16,
    backgroundColor: Colors.white,
  },
  searchCapsule: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F5F6F8',
    borderWidth: 1,
    borderColor: '#ECECEC',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    marginHorizontal: 10,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: Colors.iconDark,
    paddingVertical: 0,
  },
});

export default SidebarDrawer;
