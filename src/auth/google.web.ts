import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { SessionExpiredError } from '../gmail/client';
import { GMAIL_SCOPE, GoogleAuth, MissingPermissionError } from './types';

WebBrowser.maybeCompleteAuthSession();

const clientId = process.env.EXPO_PUBLIC_WEB_CLIENT_ID;
const discovery = { authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth' };

// Google gives browser-only apps no refresh token. The access token stays in memory, because
// any script on the page could read browser storage, so a reload means signing in again.
let accessToken: string | null = null;

export const googleAuth: GoogleAuth = {
  isConfigured: Boolean(clientId),

  hasSession: () => accessToken !== null,

  async signIn() {
    const request = new AuthSession.AuthRequest({
      clientId: clientId!,
      scopes: [GMAIL_SCOPE],
      redirectUri: AuthSession.makeRedirectUri(),
      responseType: AuthSession.ResponseType.Token,
      usePKCE: false,
    });
    const result = await request.promptAsync(discovery);
    if (result.type === 'error') throw result.error ?? new Error('Google sign-in failed');
    if (result.type !== 'success' || !result.authentication) return false;
    const { scope, accessToken: granted } = result.authentication;
    if (scope && !scope.split(' ').includes(GMAIL_SCOPE)) throw new MissingPermissionError();
    accessToken = granted;
    return true;
  },

  async getAccessToken() {
    if (!accessToken) throw new SessionExpiredError('Not signed in');
    return accessToken;
  },

  async invalidateToken(token) {
    if (accessToken === token) accessToken = null;
  },

  async signOut() {
    accessToken = null;
  },
};
