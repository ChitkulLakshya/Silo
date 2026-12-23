import '../global.css';
import { Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AuthProvider, useAuth } from '../src/auth/AuthContext';
import { ErrorView } from '../src/components/ErrorView';
import { useColors } from '../src/theme/useColors';

// Queries read the on-device database, so they must run without a connection, and what they
// return is current until the database reports a change.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { networkMode: 'always', staleTime: Infinity, retry: false },
    mutations: { networkMode: 'always' },
  },
});

// On a computer, keep the phone layout readable instead of stretching it across the window.
const frame = Platform.OS === 'web' ? 'flex-1 w-full max-w-[560px] self-center' : 'flex-1';

function RootNavigator() {
  const { status, resetStorage } = useAuth();
  const colors = useColors();

  if (status === 'loading') return null;
  if (status === 'broken') {
    return (
      <ErrorView
        message="The mail saved on this device can’t be opened. Erasing it is safe for everything already in Gmail."
        action="Erase saved mail"
        onRetry={resetStorage}
      />
    );
  }

  // Expo Router moves between these groups by itself when the session changes.
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Protected guard={status === 'signedIn'}>
        <Stack.Screen name="(inbox)" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="auto" />
          <View className="flex-1 bg-canvas">
            <View role="main" className={frame}>
              <RootNavigator />
            </View>
          </View>
        </AuthProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
