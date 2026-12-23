import { TokenSource } from '../gmail/client';

export const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.modify';

export class MissingPermissionError extends Error {
  name = 'MissingPermissionError';
  message = 'Silo needs the Gmail permission to show your email. Please sign in again and allow it.';
}

/** Implemented by google.ts (Android and iOS) and google.web.ts. */
export interface GoogleAuth extends TokenSource {
  /** False when this build lacks the client ID its platform needs. */
  isConfigured: boolean;
  /** Whether a saved session exists. Does not touch the network, so it works offline. */
  hasSession(): boolean;
  /** Resolves false if the user backed out. */
  signIn(): Promise<boolean>;
  signOut(): Promise<void>;
}
