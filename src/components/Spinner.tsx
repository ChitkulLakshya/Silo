import { ActivityIndicator, View } from 'react-native';
import { useColors } from '../theme/useColors';

export function Spinner() {
  const colors = useColors();
  return (
    <View className="flex-1 items-center justify-center">
      <ActivityIndicator size="large" color={colors.accent} accessibilityLabel="Loading" />
    </View>
  );
}
