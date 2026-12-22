import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createGmailClient, GmailClient } from '../gmail/client';
import { googleAuth } from './google';

interface AuthContextValue {
  isAuthenticated: boolean;
  isConfigured: boolean;
  /** Why the last session ended, when it was not the user's choice. */
  notice: string | null;
  gmail: GmailClient;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [isAuthenticated, setIsAuthenticated] = useState(googleAuth.hasSession);
  const [notice, setNotice] = useState<string | null>(null);

  const endSession = useCallback(
    async (reason: string | null) => {
      setIsAuthenticated(false);
      setNotice(reason);
      // The next account must never see this one's mail.
      await queryClient.cancelQueries();
      queryClient.clear();
      await googleAuth.signOut();
    },
    [queryClient],
  );

  const gmail = useMemo(
    () =>
      createGmailClient(googleAuth, () => {
        endSession('Your session ended. Please sign in again.').catch(console.warn);
      }),
    [endSession],
  );

  const signIn = useCallback(async () => {
    setNotice(null);
    if (await googleAuth.signIn()) setIsAuthenticated(true);
  }, []);

  const signOut = useCallback(() => endSession(null), [endSession]);

  const value = useMemo(
    () => ({ isAuthenticated, isConfigured: googleAuth.isConfigured, notice, gmail, signIn, signOut }),
    [isAuthenticated, notice, gmail, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
