import { useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, SectionList, Text } from 'react-native';
import { useMailSession } from '../auth/AuthContext';
import { MessageSummary } from '../gmail/types';
import { useColors } from '../theme/useColors';
import { groupByDay } from '../utils/dates';
import { InboxItem } from './InboxItem';

interface MessageListProps {
  messages: MessageSummary[];
  emptyText: string;
  onEndReached: () => void;
  isLoadingMore: boolean;
}

export function MessageList({ messages, emptyText, onEndReached, isLoadingMore }: MessageListProps) {
  const { sync } = useMailSession();
  const colors = useColors();
  const sections = useMemo(() => groupByDay(messages), [messages]);
  // Only pulling down shows this spinner; syncing in the background should not move the list.
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refresh = async () => {
    setIsRefreshing(true);
    await sync.sync();
    setIsRefreshing(false);
  };

  return (
    <SectionList
      className="flex-1"
      sections={sections}
      keyExtractor={(message) => message.id}
      renderItem={({ item }) => <InboxItem message={item} />}
      renderSectionHeader={({ section }) => (
        <Text accessibilityRole="header" className="px-6 pt-5 pb-2 text-xs font-bold text-muted uppercase tracking-wider">
          {section.title}
        </Text>
      )}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refresh} tintColor={colors.muted} />}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.5}
      ListFooterComponent={isLoadingMore ? <ActivityIndicator className="py-6" color={colors.accent} /> : null}
      ListEmptyComponent={
        <Text className="py-20 text-center text-lg font-semibold text-muted">{emptyText}</Text>
      }
      contentContainerStyle={{ paddingBottom: 120 }}
      showsVerticalScrollIndicator={false}
    />
  );
}
