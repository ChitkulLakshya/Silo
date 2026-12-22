import { Stack } from 'expo-router';
import { useKeepSynced } from '../../src/hooks/useMail';

export default function InboxLayout() {
  useKeepSynced();

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="mail/[id]" />
      <Stack.Screen name="compose" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
