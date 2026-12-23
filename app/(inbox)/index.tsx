import { ComponentProps, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useAuth, useMailSession } from '../../src/auth/AuthContext';
import { Avatar } from '../../src/components/Avatar';
import { DemoBar } from '../../src/components/DemoBar';
import { ErrorView } from '../../src/components/ErrorView';
import { IconButton } from '../../src/components/IconButton';
import { MessageList } from '../../src/components/MessageList';
import { OutboxList } from '../../src/components/OutboxList';
import { useAccount, useMailbox, useOutbox, useSearch, useSyncStatus, useUnreadCount } from '../../src/hooks/useMail';
import { confirm } from '../../src/utils/notify';

interface Mailbox {
  name: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  labelIds: string[];
}

const MAILBOXES: Mailbox[] = [
  { name: 'Inbox', icon: 'mail-outline', labelIds: ['INBOX'] },
  { name: 'Starred', icon: 'star-outline', labelIds: ['STARRED'] },
  { name: 'Sent', icon: 'send-outline', labelIds: ['SENT'] },
  { name: 'Promotions', icon: 'pricetag-outline', labelIds: ['INBOX', 'CATEGORY_PROMOTIONS'] },
  { name: 'Social', icon: 'people-outline', labelIds: ['INBOX', 'CATEGORY_SOCIAL'] },
];

const OUTBOX: Mailbox = { name: 'Outbox', icon: 'time-outline', labelIds: [] };

function useDebounced(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function unreadHeadline(count: number | null): string {
  if (count === null) return 'Inbox';
  if (count === 0) return 'No unread email';
  return `${count.toLocaleString()} unread ${count === 1 ? 'email' : 'emails'}`;
}

function Spinner() {
  return (
    <View className="flex-1 items-center justify-center">
      <ActivityIndicator size="large" color="#0B69FF" />
    </View>
  );
}

function MailboxMessages({ labelIds }: { labelIds: string[] }) {
  const mailbox = useMailbox(labelIds);
  if (mailbox.isLoading) return <Spinner />;
  if (mailbox.hasFailed) {
    return <ErrorView message="This mailbox isn’t saved on your device yet." onRetry={mailbox.retry} />;
  }
  return (
    <MessageList
      messages={mailbox.messages}
      emptyText="Nothing here."
      onEndReached={mailbox.loadMore}
      isLoadingMore={mailbox.isLoadingMore}
    />
  );
}

function SearchResults({ text }: { text: string }) {
  const { messages, isSearching, isLocalOnly, loadMore, isLoadingMore } = useSearch(text);
  if (isSearching && messages.length === 0) return <Spinner />;
  return (
    <>
      {isLocalOnly && (
        <Text className="px-6 pb-2 text-xs text-gray-600">Gmail can’t be reached. Showing matches in saved mail.</Text>
      )}
      <MessageList
        messages={messages}
        emptyText="No email matches your search."
        onEndReached={loadMore}
        isLoadingMore={isLoadingMore}
      />
    </>
  );
}

function SyncBanner() {
  const { problem } = useSyncStatus();
  if (!problem) return null;
  return (
    <Text accessibilityRole="alert" className="mx-6 mb-2 px-4 py-2 rounded-xl bg-amber-100 text-amber-900 text-xs">
      {problem === 'offline'
        ? 'You’re offline. Showing saved mail; changes will be sent when you reconnect.'
        : 'Couldn’t sync with Gmail. Silo will keep trying.'}
    </Text>
  );
}

export default function InboxScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { demo } = useMailSession();
  const email = useAccount();
  const unreadCount = useUnreadCount();
  const outbox = useOutbox();

  const [selected, setSelected] = useState(MAILBOXES[0]);
  // The Outbox disappears once everything is sent.
  const mailbox = selected === OUTBOX && outbox.length === 0 ? MAILBOXES[0] : selected;
  const mailboxes = outbox.length > 0 ? [OUTBOX, ...MAILBOXES] : MAILBOXES;

  const [isSearching, setIsSearching] = useState(false);
  const [searchText, setSearchText] = useState('');
  const debouncedSearch = useDebounced(searchText.trim(), 400);
  // Closing search takes effect at once rather than after the delay.
  const search = isSearching && searchText ? debouncedSearch : '';

  const closeSearch = () => {
    setIsSearching(false);
    setSearchText('');
  };

  const unsent = outbox.length === 1 ? '1 unsent email' : `${outbox.length} unsent emails`;
  const signOutWarning = outbox.length
    ? `${unsent} will be lost, and saved mail will be erased from this device.`
    : 'Saved mail will be erased from this device.';
  const leave = () => {
    signOut().catch(console.warn);
  };
  // The demo has nothing to lose.
  const askToLeave = demo ? leave : () => confirm('Sign out?', signOutWarning, 'Sign out', leave);
  const leaveLabel = demo ? 'Leave demo' : 'Sign out';

  return (
    <SafeAreaView className="flex-1 bg-[#F8F9FA]" edges={['top', 'left', 'right']}>
      {demo && <DemoBar demo={demo} />}
      {isSearching ? (
        <View className="px-6 py-4 flex-row items-center gap-3">
          <TextInput
            autoFocus
            accessibilityLabel="Search all mail"
            placeholder="Search all mail"
            placeholderTextColor="#6B7280"
            value={searchText}
            onChangeText={setSearchText}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            className="flex-1 h-11 px-4 rounded-full bg-white border border-gray-200 text-gray-900"
          />
          <IconButton icon="close" label="Close search" onPress={closeSearch} />
        </View>
      ) : (
        <View className="px-6 py-4 flex-row justify-between items-center">
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Signed in as ${email}. ${leaveLabel}`}
            onPress={askToLeave}
            className="flex-row items-center flex-1 mr-3"
          >
            <Avatar name={email} />
            <View className="ml-3 flex-1">
              <Text className="text-gray-900 font-bold text-sm" numberOfLines={1}>
                {email}
              </Text>
              <Text className="text-gray-500 text-xs font-semibold">{leaveLabel}</Text>
            </View>
          </TouchableOpacity>
          <IconButton icon="search" label="Search" onPress={() => setIsSearching(true)} />
        </View>
      )}

      {!isSearching && (
        <>
          <Text accessibilityRole="header" className="px-6 py-4 text-3xl font-extrabold text-gray-900">
            {mailbox.name === 'Inbox' ? unreadHeadline(unreadCount) : mailbox.name}
          </Text>
          <View className="py-2">
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}
            >
              {mailboxes.map((item) => {
                const isActive = item === mailbox;
                return (
                  <TouchableOpacity
                    key={item.name}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    onPress={() => setSelected(item)}
                    className={`flex-row items-center px-4 py-2.5 rounded-full border ${
                      isActive ? 'bg-[#0B69FF] border-[#0B69FF]' : 'bg-white border-gray-200'
                    }`}
                  >
                    <Ionicons name={item.icon} size={16} color={isActive ? '#FFFFFF' : '#4B5563'} />
                    <Text className={`ml-2 font-bold text-sm ${isActive ? 'text-white' : 'text-gray-600'}`}>
                      {item.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </>
      )}

      <SyncBanner />

      {search ? (
        <SearchResults key={search} text={search} />
      ) : mailbox === OUTBOX ? (
        <OutboxList items={outbox} />
      ) : (
        <MailboxMessages key={mailbox.name} labelIds={mailbox.labelIds} />
      )}

      <TouchableOpacity
        activeOpacity={0.8}
        accessibilityRole="button"
        className="absolute bottom-8 right-6 bg-[#0F766E] px-5 py-3.5 rounded-2xl flex-row items-center shadow-lg"
        onPress={() => router.push('/compose')}
      >
        <Feather name="plus" size={18} color="#FFFFFF" />
        <Text className="ml-1.5 text-white font-extrabold text-sm">Compose</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}
