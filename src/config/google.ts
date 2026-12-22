import { Platform } from 'react-native';

export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.modify'];

// Expo inlines EXPO_PUBLIC_* at build time, so each one must be referenced literally.
const clientIds = {
  android: process.env.EXPO_PUBLIC_ANDROID_CLIENT_ID,
  ios: process.env.EXPO_PUBLIC_IOS_CLIENT_ID,
  web: process.env.EXPO_PUBLIC_WEB_CLIENT_ID,
};

/** False when this platform has no client ID, in which case sign-in cannot work. */
export const isGoogleConfigured = Boolean(
  Platform.select({ android: clientIds.android, ios: clientIds.ios, default: clientIds.web }),
);

// The auth hook throws if its client ID is missing, so give it a placeholder and let
// the login screen explain the problem instead of crashing.
const PLACEHOLDER = 'not-configured';

export const googleClientIds = {
  androidClientId: clientIds.android || PLACEHOLDER,
  iosClientId: clientIds.ios || PLACEHOLDER,
  webClientId: clientIds.web || PLACEHOLDER,
};
