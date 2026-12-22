import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'zenmail_token';

// SecureStore has no web implementation. Browser storage is readable by any script
// on the page, so on web the session deliberately lasts only until reload.
const canPersist = Platform.OS !== 'web';

export const loadToken = async (): Promise<string | null> =>
  canPersist ? SecureStore.getItemAsync(TOKEN_KEY) : null;

export const saveToken = async (token: string): Promise<void> => {
  if (canPersist) await SecureStore.setItemAsync(TOKEN_KEY, token);
};

export const deleteToken = async (): Promise<void> => {
  if (canPersist) await SecureStore.deleteItemAsync(TOKEN_KEY);
};
