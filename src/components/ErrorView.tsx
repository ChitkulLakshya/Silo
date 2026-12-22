import { Text, TouchableOpacity, View } from 'react-native';

export function ErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View className="flex-1 items-center justify-center p-8">
      <Text className="text-gray-600 font-semibold text-center mb-4">{message}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={onRetry} className="px-6 py-3 rounded-full bg-[#0B69FF]">
        <Text className="text-white font-bold">Try again</Text>
      </TouchableOpacity>
    </View>
  );
}
