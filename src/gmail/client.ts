import { buildRawMessage, Draft } from './compose';
import { LabelChange } from './labels';
import { parseDetail, parseSummary } from './parse';
import { GmailMessage, MessageDetail, MessageSummary } from './types';

const BASE_URL = 'https://gmail.googleapis.com/gmail/v1/users/me';
const PAGE_SIZE = 20;

/** The user has to sign in again; retrying will not help. */
export class SessionExpiredError extends Error {
  name = 'SessionExpiredError';
}

export class GmailError extends Error {
  name = 'GmailError';
  constructor(
    readonly status: number,
    readonly reason: string,
    message: string,
  ) {
    super(message);
  }
}

/** Gmail reports rate limits as 429 or as 403 with a specific reason. */
export function isRetryable(error: unknown): boolean {
  if (error instanceof SessionExpiredError) return false;
  if (error instanceof GmailError) {
    return (
      error.status === 429 ||
      error.status >= 500 ||
      error.reason === 'rateLimitExceeded' ||
      error.reason === 'userRateLimitExceeded'
    );
  }
  return true; // network failure
}

export interface TokenSource {
  /** Resolves a usable access token, or throws SessionExpiredError. */
  getAccessToken(): Promise<string>;
  /** Discards a token that Google rejected, so the next one is fresh. */
  invalidateToken(token: string): Promise<void>;
}

export interface MessageQuery {
  labelIds: string[];
  search: string;
}

export interface MessagePage {
  messages: MessageSummary[];
  nextPageToken?: string;
}

async function toError(response: Response): Promise<GmailError> {
  const body = await response.json().catch(() => null);
  return new GmailError(
    response.status,
    body?.error?.errors?.[0]?.reason ?? '',
    body?.error?.message ?? `Gmail request failed (${response.status})`,
  );
}

export function createGmailClient(tokens: TokenSource, onSessionExpired: () => void) {
  async function authorizedFetch(path: string, init: RequestInit): Promise<Response> {
    const send = (token: string) =>
      fetch(`${BASE_URL}${path}`, {
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${token}` },
      });

    const token = await tokens.getAccessToken();
    const response = await send(token);
    if (response.status !== 401) return response;

    await tokens.invalidateToken(token);
    const retried = await send(await tokens.getAccessToken());
    if (retried.status === 401) throw new SessionExpiredError('Google rejected the session');
    return retried;
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    try {
      const response = await authorizedFetch(path, init);
      if (!response.ok) throw await toError(response);
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof SessionExpiredError) onSessionExpired();
      throw error;
    }
  }

  const post = <T>(path: string, body?: object) =>
    request<T>(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });

  async function getSummary(id: string): Promise<MessageSummary | null> {
    const headers = ['From', 'To', 'Subject'].map((name) => `metadataHeaders=${name}`).join('&');
    try {
      return parseSummary(await request<GmailMessage>(`/messages/${id}?format=metadata&${headers}`));
    } catch (error) {
      // Deleted elsewhere between listing and fetching: drop it, keep the page.
      if (error instanceof GmailError && error.status === 404) return null;
      throw error;
    }
  }

  return {
    async getProfile() {
      return request<{ emailAddress: string }>('/profile');
    },

    async getUnreadCount(): Promise<number> {
      const label = await request<{ messagesUnread?: number }>('/labels/INBOX');
      return label.messagesUnread ?? 0;
    },

    async listMessages({ labelIds, search }: MessageQuery, pageToken?: string): Promise<MessagePage> {
      const params = new URLSearchParams({ maxResults: String(PAGE_SIZE) });
      labelIds.forEach((label) => params.append('labelIds', label));
      if (search) params.set('q', search);
      if (pageToken) params.set('pageToken', pageToken);

      const list = await request<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?${params}`);
      const summaries = await Promise.all((list.messages ?? []).map(({ id }) => getSummary(id)));
      return {
        messages: summaries.filter((summary) => summary !== null),
        nextPageToken: list.nextPageToken,
      };
    },

    async getMessage(id: string): Promise<MessageDetail> {
      return parseDetail(await request<GmailMessage>(`/messages/${id}?format=full`));
    },

    async changeLabels(id: string, { add = [], remove = [] }: LabelChange) {
      // Trashing has its own endpoint; it is not a label edit.
      if (add.includes('TRASH')) return post(`/messages/${id}/trash`);
      return post(`/messages/${id}/modify`, { addLabelIds: add, removeLabelIds: remove });
    },

    async send(draft: Draft) {
      return post('/messages/send', { raw: buildRawMessage(draft), threadId: draft.threadId });
    },
  };
}

export type GmailClient = ReturnType<typeof createGmailClient>;
