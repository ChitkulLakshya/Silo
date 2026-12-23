import { memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { displayName } from '../gmail/address';
import { isStarred, isUnread } from '../gmail/labels';
import { MessageSummary } from '../gmail/types';
import { useMoveMessage } from '../hooks/useMoveMessage';
import { useColors } from '../theme/useColors';
import { formatListTime } from '../utils/dates';
import { Avatar } from './Avatar';

export const InboxItem = memo(function InboxItem({ message }: { message: MessageSummary }) {
  const router = useRouter();
  const colors = useColors();
  const move = useMoveMessage();
  const canArchive = message.labelIds.includes('INBOX');
  const unread = isUnread(message);
  const sender = displayName(message.from);

  const archive = () => move.archive(message);

  const row = (
    <TouchableOpacity
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={[
        unread && 'Unread',
        isStarred(message) && 'Starred',
        // From here on the same as what is shown, so that voice control finds the row by its text.
        sender,
        formatListTime(message.date),
        message.subject || '(no subject)',
        message.snippet,
      ]
        .filter(Boolean)
        .join('. ')}
      accessibilityActions={canArchive ? [{ name: 'archive', label: 'Archive' }] : undefined}
      onAccessibilityAction={archive}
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
            // Hidden from screen readers, which get the same thing as an action on the row.
            <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <TouchableOpacity
                focusable={false}
                className="flex-1 bg-accent justify-center px-6 rounded-r-2xl"
                onPress={archive}
              >
                <Text className="text-on-accent font-extrabold">Archive</Text>
              </TouchableOpacity>
            </View>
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
