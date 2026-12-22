import { ComponentProps, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  SectionList,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../src/auth/AuthContext';
import { Avatar } from '../../src/components/Avatar';
import { ErrorView } from '../../src/components/ErrorView';
import { IconButton } from '../../src/components/IconButton';
import { InboxItem } from '../../src/components/InboxItem';
import { useMessages, useProfile, useUnreadCount } from '../../src/hooks/useGmail';
import { groupByDay } from '../../src/utils/dates';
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

function useDebounced(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function unreadHeadline(count: number | undefined): string {
  if (count === undefined) return 'Inbox';
  if (count === 0) return 'No unread email';
  return `${count.toLocaleString()} unread ${count === 1 ? 'email' : 'emails'}`;
}

export default function InboxScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const { data: profile } = useProfile();
  const { data: unreadCount, refetch: refetchUnread } = useUnreadCount();

  const [mailbox, setMailbox] = useState(MAILBOXES[0]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchText, setSearchText] = useState('');
  const debouncedSearch = useDebounced(searchText.trim(), 400);
  // Closing search takes effect at once rather than after the delay.
  const search = isSearching && searchText ? debouncedSearch : '';

  // Search covers all mail, not only the open mailbox.
  const messages = useMessages({ labelIds: search ? [] : mailbox.labelIds, search });
  const sections = useMemo(
    () => groupByDay(messages.data?.pages.flatMap((page) => page.messages) ?? []),
    [messages.data],
  );

  const [isRefreshing, setIsRefreshing] = useState(false);
  const refresh = async () => {
    setIsRefreshing(true);
    await Promise.all([messages.refetch(), refetchUnread()]);
    setIsRefreshing(false);
  };

  const closeSearch = () => {
    setIsSearching(false);
    setSearchText('');
  };

  const email = profile?.emailAddress ?? '';
  const askToSignOut = () =>
    confirm('Sign out?', `Silo will forget ${email || 'this account'} on this device.`, 'Sign out', () => {
      signOut().catch(console.warn);
    });

  return (
    <SafeAreaView className="flex-1 bg-[#F8F9FA]" edges={['top', 'left', 'right']}>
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
            accessibilityLabel={`Signed in as ${email}. Sign out`}
            onPress={askToSignOut}
            className="flex-row items-center flex-1 mr-3"
          >
            <Avatar name={email} />
            <View className="ml-3 flex-1">
              <Text className="text-gray-900 font-bold text-sm" numberOfLines={1}>
                {email}
              </Text>
              <Text className="text-gray-500 text-xs font-semibold">Sign out</Text>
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
              {MAILBOXES.map((item) => {
                const isActive = item === mailbox;
                return (
                  <TouchableOpacity
                    key={item.name}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    onPress={() => setMailbox(item)}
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

      {messages.isPending ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0B69FF" />
        </View>
      ) : messages.isError && sections.length === 0 ? (
        <ErrorView message="Could not load your email." onRetry={() => messages.refetch()} />
      ) : (
        <SectionList
          className="flex-1"
          sections={sections}
          keyExtractor={(message) => message.id}
          renderItem={({ item }) => <InboxItem message={item} />}
          renderSectionHeader={({ section }) => (
            <Text className="px-6 pt-5 pb-2 text-xs font-bold text-gray-500 uppercase tracking-wider">
              {section.title}
            </Text>
          )}
          stickySectionHeadersEnabled={false}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} />}
          onEndReached={() => {
            if (messages.hasNextPage && !messages.isFetchingNextPage) messages.fetchNextPage();
          }}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            messages.isFetchingNextPage ? <ActivityIndicator className="py-6" color="#0B69FF" /> : null
          }
          ListEmptyComponent={
            <Text className="py-20 text-center text-lg font-semibold text-gray-500">
              {search ? 'No email matches your search.' : 'Nothing here.'}
            </Text>
          }
          contentContainerStyle={{ paddingBottom: 120 }}
          showsVerticalScrollIndicator={false}
        />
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
