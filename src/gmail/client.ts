import { LabelChange } from './labels';
import { findPart, parseBody, parseSummary } from './parse';
import { GmailMessage, MessageBody, MessageSummary } from './types';

const BASE_URL = 'https://gmail.googleapis.com/gmail/v1/users/me';
const PAGE_SIZE = 20;
const TIMEOUT_MS = 30_000;
/** Attachments can be 25 MB. */
const FILE_TIMEOUT_MS = 180_000;

/** The user has to sign in again; retrying will not help. */
export class SessionExpiredError extends Error {
  name = 'SessionExpiredError';
}

/** Gmail could not be reached. Whether it received the request is unknown. */
export class NetworkError extends Error {
  name = 'NetworkError';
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
  if (error instanceof GmailError) {
    return (
      error.status === 429 ||
      error.status >= 500 ||
      error.reason === 'rateLimitExceeded' ||
      error.reason === 'userRateLimitExceeded'
    );
  }
  return error instanceof NetworkError;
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

interface HistoryPage {
  changedIds: string[];
  deletedIds: string[];
  historyId: string;
  nextPageToken?: string;
}

interface Reply {
  ok: boolean;
  status: number;
  body: string;
}

/**
 * Without a limit, one request that never completes would hold up every later one.
 * The limit covers the whole reply, since a connection can also stall halfway through it.
 */
async function send(url: string, init: RequestInit, timeout: number): Promise<Reply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    // A rejected token needs no explanation, and must be noticed even if the rest never arrives.
    const body = response.status === 401 ? '' : await response.text();
    return { ok: response.ok, status: response.status, body };
  } catch (error) {
    throw new NetworkError('Could not reach Gmail', { cause: error });
  } finally {
    clearTimeout(timer);
  }
}

function toError({ status, body }: Reply): GmailError {
  let details: { message?: string; errors?: { reason?: string }[] } | undefined;
  try {
    details = JSON.parse(body).error;
  } catch {
    // Not from the Gmail API itself, so there is nothing more to tell.
  }
  return new GmailError(status, details?.errors?.[0]?.reason ?? '', details?.message ?? `Gmail request failed (${status})`);
}

export function createGmailClient(tokens: TokenSource, onSessionExpired: () => void) {
  async function getToken(): Promise<string> {
    try {
      return await tokens.getAccessToken();
    } catch (error) {
      if (error instanceof SessionExpiredError) throw error;
      throw new NetworkError('Could not refresh the session', { cause: error });
    }
  }

  async function authorizedFetch(path: string, init: RequestInit, timeout = TIMEOUT_MS): Promise<Reply> {
    const attempt = (token: string) =>
      send(
        `${BASE_URL}${path}`,
        { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } },
        timeout,
      );

    const token = await getToken();
    const response = await attempt(token);
    if (response.status !== 401) return response;

    await tokens.invalidateToken(token);
    const retried = await attempt(await getToken());
    if (retried.status === 401) throw new SessionExpiredError('Google rejected the session');
    return retried;
  }

  async function request<T>(path: string, init: RequestInit = {}, timeout?: number): Promise<T> {
    try {
      const reply = await authorizedFetch(path, init, timeout);
      if (!reply.ok) throw toError(reply);
      return JSON.parse(reply.body) as T;
    } catch (error) {
      if (error instanceof SessionExpiredError) onSessionExpired();
      throw error;
    }
  }

  const post = <T>(path: string, body: object = {}) =>
    request<T>(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  /** Resolves null for a message that no longer exists. */
  async function findMessage(id: string, format: string): Promise<GmailMessage | null> {
    try {
      return await request<GmailMessage>(`/messages/${id}?${format}`);
    } catch (error) {
      if (error instanceof GmailError && error.status === 404) return null;
      throw error;
    }
  }

  return {
    async getProfile() {
      return request<{ emailAddress: string; historyId: string }>('/profile');
    },

    async getUnreadCount(): Promise<number> {
      const label = await request<{ messagesUnread?: number }>('/labels/INBOX');
      return label.messagesUnread ?? 0;
    },

    async listIds({ labelIds, search }: MessageQuery, pageToken?: string) {
      const params = new URLSearchParams({ maxResults: String(PAGE_SIZE) });
      labelIds.forEach((label) => params.append('labelIds', label));
      if (search) params.set('q', search);
      if (pageToken) params.set('pageToken', pageToken);

      const list = await request<{ messages?: { id: string }[]; nextPageToken?: string }>(`/messages?${params}`);
      return { ids: (list.messages ?? []).map(({ id }) => id), nextPageToken: list.nextPageToken };
    },

    /** Lists what changed after a point in time. Throws a 404 GmailError when that is too long ago. */
    async getHistory(startHistoryId: string, pageToken?: string): Promise<HistoryPage> {
      const params = new URLSearchParams({ startHistoryId, maxResults: '500' });
      if (pageToken) params.set('pageToken', pageToken);

      type Entry = { message: { id: string } };
      const page = await request<{
        history?: Partial<Record<'messagesAdded' | 'messagesDeleted' | 'labelsAdded' | 'labelsRemoved', Entry[]>>[];
        historyId: string;
        nextPageToken?: string;
      }>(`/history?${params}`);
      const idsOf = (entries: Entry[] = []) => entries.map(({ message }) => message.id);
      const history = page.history ?? [];
      return {
        changedIds: history.flatMap((record) => [
          ...idsOf(record.messagesAdded),
          ...idsOf(record.labelsAdded),
          ...idsOf(record.labelsRemoved),
        ]),
        deletedIds: history.flatMap((record) => idsOf(record.messagesDeleted)),
        historyId: page.historyId,
        nextPageToken: page.nextPageToken,
      };
    },

    /** Costs a third of the quota that a full message does. */
    async getSummary(id: string): Promise<MessageSummary | null> {
      const headers = ['From', 'To', 'Subject'].map((name) => `metadataHeaders=${name}`).join('&');
      const message = await findMessage(id, `format=metadata&${headers}`);
      return message && parseSummary(message);
    },

    async getMessage(id: string): Promise<{ summary: MessageSummary; body: MessageBody } | null> {
      const message = await findMessage(id, 'format=full');
      return message && { summary: parseSummary(message), body: parseBody(message) };
    },

    async changeLabels(id: string, { add = [], remove = [] }: LabelChange): Promise<void> {
      // Trashing has its own endpoint; it is not a label edit.
      if (add.includes('TRASH')) {
        await post(`/messages/${id}/trash`);
        return;
      }
      if (remove.includes('TRASH')) await post(`/messages/${id}/untrash`);
      const removeLabelIds = remove.filter((label) => label !== 'TRASH');
      if (add.length + removeLabelIds.length > 0) {
        await post(`/messages/${id}/modify`, { addLabelIds: add, removeLabelIds });
      }
    },

    /** Downloads files from a message as base64url, by part ID. Leaves out any that are missing. */
    async getFiles(messageId: string, partIds: string[]): Promise<Map<string, string>> {
      // Gmail's attachment IDs expire, so look them up again each time.
      const message = await findMessage(messageId, 'format=full');
      const files = new Map<string, string>();
      for (const partId of partIds) {
        const body = findPart(message?.payload, partId)?.body;
        const path = `/messages/${messageId}/attachments/${body?.attachmentId}`;
        const file = body?.attachmentId ? await request<{ data?: string }>(path, {}, FILE_TIMEOUT_MS) : body;
        if (file?.data !== undefined) files.set(partId, file.data);
      }
      return files;
    },

    async createDraft(raw: string, threadId?: string): Promise<string> {
      return (await post<{ id: string }>('/drafts', { message: { raw, threadId } })).id;
    },

    /** Sends the given text in place of whatever the draft held. Gmail then deletes the draft. */
    async sendDraft(id: string, raw: string, threadId?: string) {
      return post('/drafts/send', { id, message: { raw, threadId } });
    },

    async deleteDraft(id: string) {
      await authorizedFetch(`/drafts/${id}`, { method: 'DELETE' });
    },
  };
}

export type GmailClient = ReturnType<typeof createGmailClient>;
