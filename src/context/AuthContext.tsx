import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { deleteToken, loadToken, saveToken } from '../utils/tokenStorage';

type AuthContextType = {
  /** True until the stored session has been read; screens should not redirect before then. */
  isLoading: boolean;
  isAuthenticated: boolean;
  accessToken: string | null;
  login: (token: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadToken()
      .then(setAccessToken)
      .catch((error) => console.warn('Could not read the stored session', error))
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (token: string) => {
    await saveToken(token);
    setAccessToken(token);
  }, []);

  const logout = useCallback(async () => {
    await deleteToken();
    setAccessToken(null);
  }, []);

  const value = useMemo(
    () => ({ isLoading, isAuthenticated: accessToken !== null, accessToken, login, logout }),
    [isLoading, accessToken, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
