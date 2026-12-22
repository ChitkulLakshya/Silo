import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { OutboxItem } from '../mail/store';
import { useOutboxActions } from '../hooks/useMail';
import { confirm, notify } from '../utils/notify';

const tooLate = () => notify('Already on its way', 'This email is being sent and can no longer be changed.');

export function OutboxList({ items }: { items: OutboxItem[] }) {
  const router = useRouter();
  const { hold, discard } = useOutboxActions();

  const edit = async (item: OutboxItem) => {
    if (await hold(item.id)) router.push({ pathname: '/compose', params: { mode: 'edit', id: String(item.id) } });
    else tooLate();
  };
  const askToDiscard = (item: OutboxItem) =>
    confirm('Discard this email?', 'It has not been sent and will be lost.', 'Discard', async () => {
      if (!(await discard(item.id))) tooLate();
    });

  return (
    <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 120, gap: 8 }}>
      {items.map((item) => (
        <View key={item.id} className="bg-white p-4 rounded-2xl border border-gray-100">
          <Text className="text-gray-900 font-bold text-[15px]" numberOfLines={1}>
            To {item.draft.to}
          </Text>
          <Text className="text-gray-800 text-[13px] mt-0.5" numberOfLines={1}>
            {item.draft.subject || '(no subject)'}
          </Text>
          <Text className={`text-xs mt-1 ${item.problem ? 'text-red-700' : 'text-gray-500'}`}>
            {item.problem ?? (item.sendAttempted ? 'Checking that it was sent…' : 'Waiting to send')}
          </Text>
          {!item.sendAttempted && (
            <View className="flex-row gap-6 mt-3">
              <TouchableOpacity accessibilityRole="button" onPress={() => edit(item)} hitSlop={8}>
                <Text className="text-[#0B69FF] font-bold text-sm">Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" onPress={() => askToDiscard(item)} hitSlop={8}>
                <Text className="text-red-700 font-bold text-sm">Discard</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ))}
    </ScrollView>
  );
}
