import { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { displayName } from '../gmail/address';
import { isStarred, isUnread } from '../gmail/labels';
import { MessageSummary } from '../gmail/types';
import { useChangeLabels } from '../hooks/useGmail';
import { formatListTime } from '../utils/dates';
import { Avatar } from './Avatar';

export const InboxItem = memo(function InboxItem({ message }: { message: MessageSummary }) {
  const router = useRouter();
  const { mutate: changeLabels } = useChangeLabels();
  const canArchive = message.labelIds.includes('INBOX');
  const unread = isUnread(message);
  const sender = displayName(message.from);

  const archive = () => changeLabels({ id: message.id, remove: ['INBOX'], action: 'archive this email' });

  const row = (
    <TouchableOpacity
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${sender}. ${message.subject}`}
      className="flex-row bg-white p-4 rounded-2xl border border-gray-100"
      onPress={() => router.push(`/mail/${message.id}`)}
    >
      <Avatar name={sender} />
      <View className="flex-1 ml-3.5">
        <View className="flex-row items-center mb-1">
          <Text
            className={`flex-1 text-gray-900 text-[15px] mr-2 ${unread ? 'font-extrabold' : 'font-medium'}`}
            numberOfLines={1}
          >
            {sender}
          </Text>
          {isStarred(message) && <Ionicons name="star" size={12} color="#FF9F0A" style={{ marginRight: 6 }} />}
          <Text className={`text-[11px] font-bold ${unread ? 'text-[#0B69FF]' : 'text-gray-500'}`}>
            {formatListTime(message.date)}
          </Text>
        </View>
        <Text className={`text-gray-800 text-[13px] mb-0.5 ${unread ? 'font-bold' : ''}`} numberOfLines={1}>
          {message.subject || '(no subject)'}
        </Text>
        <Text className="text-gray-500 text-xs" numberOfLines={1}>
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
              className="bg-red-500 justify-center px-6 rounded-r-2xl"
              onPress={archive}
            >
              <Text className="text-white font-extrabold">Archive</Text>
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
