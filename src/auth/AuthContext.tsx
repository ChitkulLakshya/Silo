import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { DemoGmail } from '../demo/demoGmail';
import { isDemoLink, rememberDemo } from '../demo/link';
import { createGmailClient } from '../gmail/client';
import { openDatabase, openDemoDatabase, resetDatabase } from '../mail/database';
import { MailStore } from '../mail/store';
import { SyncEngine } from '../mail/sync';
import { notify } from '../utils/notify';
import { clearOpenedFiles } from '../utils/openFile';
import { googleAuth } from './google';

/** Everything the signed-in screens work with. A new one is made for every sign-in. */
interface MailSession {
  store: MailStore;
  sync: SyncEngine;
  /** Present when this is the demo, with no Google account involved. */
  demo?: DemoGmail;
}

interface AuthContextValue {
  /** 'broken' means the mail saved on this device cannot be opened. */
  status: 'loading' | 'broken' | 'signedOut' | 'signedIn';
  session: MailSession | null;
  isConfigured: boolean;
  /** Why the last session ended, when it was not the user's choice. */
  notice: string | null;
  signIn: () => Promise<void>;
  startDemo: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Erases mail that cannot be opened and starts again. */
  resetStorage: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [store, setStore] = useState<MailStore | null>(null);
  const [isBroken, setIsBroken] = useState(false);
  const [session, setSession] = useState<MailSession | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const activeSession = useRef<MailSession | null>(null);

  const leaveSession = useCallback(() => {
    activeSession.current?.sync.stop();
    activeSession.current?.demo?.stop();
    activeSession.current = null;
    setSession(null);
    queryClient.clear();
  }, [queryClient]);

  /** Mail and unsent changes stay, encrypted, for when the same account signs in again. */
  const expireSession = useCallback(() => {
    if (!activeSession.current) return;
    leaveSession();
    setNotice('Your session ended. Please sign in again.');
    googleAuth.signOut().catch(console.warn);
  }, [leaveSession]);

  const startSession = useCallback(
    (openStore: MailStore, demo?: DemoGmail) => {
      // A request left over from an earlier session must not end this one.
      const expire = () => {
        if (activeSession.current === started) expireSession();
      };
      const gmail = demo?.client ?? createGmailClient(googleAuth, expire);
      const sync = new SyncEngine(gmail, openStore, (message) => notify('Something went wrong', message));
      const started: MailSession = { store: openStore, sync, demo };
      demo?.start(() => sync.sync());
      activeSession.current = started;
      setSession(started);
    },
    [expireSession],
  );

  const startDemo = useCallback(async () => {
    const demo = new DemoGmail();
    rememberDemo(true);
    startSession(await MailStore.open(await openDemoDatabase()), demo);
  }, [startSession]);

  const openStorage = useCallback(
    () =>
      openDatabase()
        .then(MailStore.open)
        .then(async (opened) => {
          // No network needed, so saved mail is available offline straight away.
          if (googleAuth.hasSession()) startSession(opened);
          else if (isDemoLink()) await startDemo();
          setStore(opened);
        })
        .catch((error) => {
          console.warn('Could not open saved mail', error);
          setIsBroken(true);
        }),
    [startSession, startDemo],
  );

  useEffect(() => {
    openStorage();
  }, [openStorage]);

  const resetStorage = useCallback(async () => {
    await resetDatabase();
    setIsBroken(false);
    await openStorage();
  }, [openStorage]);

  const signIn = useCallback(async () => {
    setNotice(null);
    if (!store || !(await googleAuth.signIn())) return;
    try {
      // Before anything is shown: this erases saved mail that belongs to a different account.
      const { emailAddress } = await createGmailClient(googleAuth, () => {}).getProfile();
      await store.setAccount(emailAddress);
    } catch (error) {
      await googleAuth.signOut();
      throw error;
    }
    startSession(store);
  }, [store, startSession]);

  const signOut = useCallback(async () => {
    const wasDemo = Boolean(activeSession.current?.demo);
    leaveSession();
    try {
      clearOpenedFiles();
    } catch (error) {
      // Must not get in the way of erasing mail and signing out.
      console.warn('Could not remove opened attachments', error);
    }
    if (wasDemo) {
      rememberDemo(false);
      return;
    }
    await Promise.all([store?.erase(), googleAuth.signOut()]);
  }, [leaveSession, store]);

  const status = isBroken ? 'broken' : !store ? 'loading' : session ? 'signedIn' : 'signedOut';
  const value = useMemo(
    () => ({ status, session, isConfigured: googleAuth.isConfigured, notice, signIn, startDemo, signOut, resetStorage }) as const,
    [status, session, notice, signIn, startDemo, signOut, resetStorage],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}

/** For screens that exist only while signed in. */
export function useMailSession(): MailSession {
  const { session } = useAuth();
  // During sign-out a screen can render once more before it is removed; it keeps its last session.
  const [initial] = useState(session);
  const current = session ?? initial;
  if (!current) throw new Error('useMailSession must be used on a signed-in screen');
  return current;
}
