import { useState } from 'react';
import { View, Text, TouchableOpacity, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';

const NOT_CONFIGURED =
  'Google sign-in is not set up in this build. Add your client ID to .env (see .env.example) and rebuild.';

export function LoginScreen() {
  const { signIn, isConfigured, notice } = useAuth();
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setError(null);
    setIsSigningIn(true);
    try {
      await signIn();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Google sign-in failed. Please try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const message = isConfigured ? (error ?? notice) : NOT_CONFIGURED;

  return (
    <SafeAreaView className="flex-1 bg-[#F9FAFB]">
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />
      <View className="flex-1 items-center justify-center px-8">
        
        {/* Logo Section */}
        <View className="w-24 h-24 bg-white rounded-3xl shadow-xl shadow-gray-200 items-center justify-center mb-8 border border-gray-100">
          <MaterialCommunityIcons name="shield-lock-outline" size={48} color="#0A56CF" />
        </View>

        <Text className="text-4xl font-extrabold text-gray-900 tracking-tight mb-2">
          SILO
        </Text>
        <Text className="text-lg text-gray-500 font-medium text-center mb-12">
          Your work email, on its own
        </Text>

        {/* Action Section */}
        <View className="w-full">
          <TouchableOpacity 
            activeOpacity={0.8}
            accessibilityRole="button"
            onPress={handleSignIn}
            disabled={!isConfigured || isSigningIn}
            className="w-full bg-[#0A56CF] rounded-2xl py-4 flex-row items-center justify-center shadow-lg shadow-blue-500/30 disabled:opacity-50"
          >
            <MaterialCommunityIcons name="google" size={24} color="#ffffff" className="mr-3" />
            <Text className="text-white font-bold text-lg ml-2">Connect Work Email</Text>
          </TouchableOpacity>
          {message && (
            <Text accessibilityRole="alert" className="text-red-600 text-sm font-medium text-center mt-4">
              {message}
            </Text>
          )}
        </View>

        {/* Security Microcopy */}
        <View className="mt-8 bg-gray-100 rounded-2xl p-4 flex-row items-start border border-gray-200">
          <Feather name="info" size={20} color="#4B5563" className="mt-0.5" />
          <Text className="text-sm text-gray-600 font-medium ml-3 flex-1 leading-relaxed">
            Silo only asks for access to Gmail. It <Text className="font-bold text-gray-900">never</Text> requests your Google Photos or Drive.
          </Text>
        </View>

      </View>
    </SafeAreaView>
  );
}
