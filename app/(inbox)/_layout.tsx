import { Stack } from 'expo-router';
import { UndoProvider } from '../../src/components/UndoBar';
import { useKeepSynced } from '../../src/hooks/useMail';
import { useColors } from '../../src/theme/useColors';

export default function InboxLayout() {
  useKeepSynced();
  const colors = useColors();

  return (
    <UndoProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="mail/[id]" />
        <Stack.Screen name="compose" options={{ presentation: 'modal' }} />
      </Stack>
    </UndoProvider>
  );
}
