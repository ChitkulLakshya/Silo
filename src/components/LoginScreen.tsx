import { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';
import { useColors } from '../theme/useColors';

export function LoginScreen() {
  const { signIn, startDemo, isConfigured, notice } = useAuth();
  const colors = useColors();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>, failure: string) => {
    setError(null);
    setIsBusy(true);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : failure);
    } finally {
      setIsBusy(false);
    }
  };

  const message = error ?? notice;

  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <View className="flex-1 items-center justify-center px-8">
        <View className="w-24 h-24 bg-surface rounded-3xl items-center justify-center mb-8 border border-line">
          <MaterialCommunityIcons name="shield-lock-outline" size={48} color={colors.accent} />
        </View>

        <Text accessibilityRole="header" className="text-4xl font-extrabold text-ink tracking-tight mb-2">
          SILO
        </Text>
        <Text className="text-lg text-muted font-medium text-center mb-12">
          Your work email, on its own
        </Text>

        <View className="w-full">
          {isConfigured && (
            <TouchableOpacity
              activeOpacity={0.8}
              accessibilityRole="button"
              onPress={() => run(signIn, 'Google sign-in failed. Please try again.')}
              disabled={isBusy}
              className="w-full bg-accent rounded-2xl py-4 mb-3 flex-row items-center justify-center disabled:opacity-50"
            >
              <MaterialCommunityIcons name="google" size={24} color={colors['on-accent']} />
              <Text className="text-on-accent font-bold text-lg ml-2">Connect Work Email</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            activeOpacity={0.8}
            accessibilityRole="button"
            onPress={() => run(startDemo, 'The demo could not start. Please try again.')}
            disabled={isBusy}
            className={`w-full rounded-2xl py-4 items-center border border-accent disabled:opacity-50 ${
              isConfigured ? 'bg-surface' : 'bg-accent'
            }`}
          >
            <Text className={`font-bold text-lg ${isConfigured ? 'text-accent' : 'text-on-accent'}`}>Try the demo</Text>
          </TouchableOpacity>
          <Text className="text-muted text-sm text-center mt-3">
            {isConfigured
              ? 'The demo uses made-up mail and needs no account.'
              : 'Made-up mail, no account needed. Google sign-in is not set up in this build.'}
          </Text>
          {message && (
            <Text accessibilityRole="alert" className="text-danger text-sm font-medium text-center mt-4">
              {message}
            </Text>
          )}
        </View>

        <View className="mt-8 bg-raised rounded-2xl p-4 flex-row items-start border border-line">
          <Feather name="info" size={20} color={colors.muted} className="mt-0.5" />
          <Text className="text-sm text-muted font-medium ml-3 flex-1 leading-relaxed">
            Silo only asks for access to Gmail. It <Text className="font-bold text-ink">never</Text> requests your Google Photos or Drive.
          </Text>
        </View>

      </View>
    </SafeAreaView>
  );
}
