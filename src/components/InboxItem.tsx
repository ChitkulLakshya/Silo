import { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { displayName } from '../gmail/address';
import { isStarred, isUnread } from '../gmail/labels';
import { MessageSummary } from '../gmail/types';
import { useChangeLabels } from '../hooks/useMail';
import { useColors } from '../theme/useColors';
import { formatListTime } from '../utils/dates';
import { Avatar } from './Avatar';

export const InboxItem = memo(function InboxItem({ message }: { message: MessageSummary }) {
  const router = useRouter();
  const colors = useColors();
  const changeLabels = useChangeLabels();
  const canArchive = message.labelIds.includes('INBOX');
  const unread = isUnread(message);
  const sender = displayName(message.from);

  const archive = () => changeLabels(message.id, { remove: ['INBOX'] }, 'archive this email');

  const row = (
    <TouchableOpacity
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${sender}. ${message.subject}`}
      className="flex-row bg-surface p-4 rounded-2xl border border-line"
      onPress={() => router.push(`/mail/${message.id}`)}
    >
      <Avatar name={sender} />
      <View className="flex-1 ml-3.5">
        <View className="flex-row items-center mb-1">
          <Text
            className={`flex-1 text-ink text-[15px] mr-2 ${unread ? 'font-extrabold' : 'font-medium'}`}
            numberOfLines={1}
          >
            {sender}
          </Text>
          {isStarred(message) && <Ionicons name="star" size={12} color={colors.star} style={{ marginRight: 6 }} />}
          <Text className={`text-[11px] font-bold ${unread ? 'text-accent' : 'text-muted'}`}>
            {formatListTime(message.date)}
          </Text>
        </View>
        <Text className={`text-ink text-[13px] mb-0.5 ${unread ? 'font-bold' : ''}`} numberOfLines={1}>
          {message.subject || '(no subject)'}
        </Text>
        <Text className="text-muted text-xs" numberOfLines={1}>
          {message.snippet}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View className="px-6 py-1">
      {canArchive ? (
        <Swipeable
          renderRightActions={() => (
            <TouchableOpacity
              accessibilityRole="button"
              className="bg-accent justify-center px-6 rounded-r-2xl"
              onPress={archive}
            >
              <Text className="text-on-accent font-extrabold">Archive</Text>
            </TouchableOpacity>
          )}
        >
          {row}
        </Swipeable>
      ) : (
        row
      )}
    </View>
  );
});
