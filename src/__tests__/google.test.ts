import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { googleAuth } from '../auth/google';
import { GMAIL_SCOPE, MissingPermissionError } from '../auth/types';
import { SessionExpiredError } from '../gmail/client';

jest.mock('react-native/Libraries/Utilities/Platform', () => ({
  __esModule: true,
  default: { OS: 'android', select: (options: Record<string, unknown>) => options.android ?? options.default },
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(),
    signIn: jest.fn(),
    signInSilently: jest.fn(),
    signOut: jest.fn(),
    getCurrentUser: jest.fn(),
    getTokens: jest.fn(),
    clearCachedAccessToken: jest.fn(),
  },
  isSuccessResponse: (response: { type: string }) => response.type === 'success',
  isErrorWithCode: (error: { code?: string }) => Boolean(error.code),
  statusCodes: { SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED' },
}));

const google = jest.mocked(GoogleSignin);
const success = (scopes: string[]) => ({ type: 'success', data: { scopes } }) as never;

beforeEach(async () => {
  await googleAuth.signOut();
  jest.clearAllMocks();
});

it('refuses a sign-in without the Gmail permission', async () => {
  google.signIn.mockResolvedValue(success(['email']));
  await expect(googleAuth.signIn()).rejects.toThrow(MissingPermissionError);
  expect(google.signOut).toHaveBeenCalled();
});

it('reports a cancelled sign-in without an error', async () => {
  google.signIn.mockResolvedValue({ type: 'cancelled', data: null });
  await expect(googleAuth.signIn()).resolves.toBe(false);
});

it('restores the session and asks for one token however many callers there are', async () => {
  google.getCurrentUser.mockReturnValue(null);
  google.signInSilently.mockResolvedValue(success([GMAIL_SCOPE]));
  google.getTokens.mockResolvedValue({ idToken: '', accessToken: 'token' });
  await expect(Promise.all([googleAuth.getAccessToken(), googleAuth.getAccessToken()])).resolves.toEqual([
    'token',
    'token',
  ]);
  expect(google.getTokens).toHaveBeenCalledTimes(1);
});

it('ends the session when access was revoked, but not when offline', async () => {
  google.getCurrentUser.mockReturnValue(null);
  google.signInSilently.mockResolvedValue({ type: 'noSavedCredentialFound', data: null });
  await expect(googleAuth.getAccessToken()).rejects.toThrow(SessionExpiredError);

  google.signInSilently.mockRejectedValue(new Error('offline'));
  await expect(googleAuth.getAccessToken()).rejects.toThrow('offline');
});
