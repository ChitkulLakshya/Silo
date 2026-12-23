import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';
import { SessionExpiredError } from '../gmail/client';
import { GMAIL_SCOPE, GoogleAuth, MissingPermissionError } from './types';
import { createTokenCache } from './tokenCache';

// Android identifies the app by package name and signing certificate, so only iOS needs an ID here.
const iosClientId = process.env.EXPO_PUBLIC_IOS_CLIENT_ID;
const isConfigured = Platform.OS === 'android' || Boolean(iosClientId);

if (isConfigured) GoogleSignin.configure({ scopes: [GMAIL_SCOPE], iosClientId });

// Google's SDK holds the refresh token in its own protected storage; Silo never sees it.
const tokens = createTokenCache(async () => {
  if (!GoogleSignin.getCurrentUser()) {
    const restored = await GoogleSignin.signInSilently();
    if (restored.type !== 'success') throw new SessionExpiredError('No saved Google session');
  }
  try {
    return (await GoogleSignin.getTokens()).accessToken;
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_REQUIRED) {
      throw new SessionExpiredError('Google requires signing in again');
    }
    throw error;
  }
});

export const googleAuth: GoogleAuth = {
  isConfigured,

  hasSession: () => isConfigured && GoogleSignin.hasPreviousSignIn(),

  async signIn() {
    await GoogleSignin.hasPlayServices();
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return false;
    // Google lets people untick individual permissions on the consent screen.
    if (!response.data.scopes.includes(GMAIL_SCOPE)) {
      await GoogleSignin.signOut();
      throw new MissingPermissionError();
    }
    tokens.clear();
    return true;
  },

  getAccessToken: tokens.get,

  async invalidateToken(token) {
    if (tokens.invalidate(token)) await GoogleSignin.clearCachedAccessToken(token);
  },

  async signOut() {
    tokens.clear();
    await GoogleSignin.signOut();
  },
};
