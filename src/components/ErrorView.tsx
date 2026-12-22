import { Text, TouchableOpacity, View } from 'react-native';

interface ErrorViewProps {
  message: string;
  action?: string;
  onRetry: () => void;
}

export function ErrorView({ message, action = 'Try again', onRetry }: ErrorViewProps) {
  return (
    <View className="flex-1 items-center justify-center p-8">
      <Text className="text-gray-600 font-semibold text-center mb-4">{message}</Text>
      <TouchableOpacity accessibilityRole="button" onPress={onRetry} className="px-6 py-3 rounded-full bg-[#0B69FF]">
        <Text className="text-white font-bold">{action}</Text>
      </TouchableOpacity>
    </View>
  );
}
