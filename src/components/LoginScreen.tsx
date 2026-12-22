import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { GMAIL_SCOPES, googleClientIds, isGoogleConfigured } from '../config/google';

WebBrowser.maybeCompleteAuthSession();

interface LoginScreenProps {
  onLogin: (accessToken: string) => Promise<void>;
}

export function LoginScreen({ onLogin }: LoginScreenProps) {
  const [request, response, promptAsync] = Google.useAuthRequest({
    ...googleClientIds,
    scopes: GMAIL_SCOPES,
  });
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    const token = response?.type === 'success' ? response.authentication?.accessToken : null;
    if (token) onLogin(token).catch(() => setSaveFailed(true));
  }, [response, onLogin]);

  let message: string | null = null;
  if (!isGoogleConfigured) {
    message =
      'Google sign-in is not set up in this build. Add your client IDs to .env (see .env.example) and restart.';
  } else if (saveFailed) {
    message = 'Could not save your session. Please try again.';
  } else if (response?.type === 'error') {
    message = response.error?.message ?? 'Google sign-in failed. Please try again.';
  }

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
            onPress={() => {
              setSaveFailed(false);
              promptAsync();
            }}
            disabled={!request || !isGoogleConfigured}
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
