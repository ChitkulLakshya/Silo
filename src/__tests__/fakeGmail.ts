import { GmailClient, GmailError, NetworkError } from '../gmail/client';
import { applyLabelChange, LabelChange } from '../gmail/labels';
import { MessageSummary } from '../gmail/types';

export const makeMessage = (id: string, date: number, labelIds = ['INBOX']): MessageSummary => ({
  id,
  threadId: id,
  labelIds,
  from: { name: 'Ann', email: 'ann@x.test' },
  to: [{ name: '', email: 'me@x.test' }],
  subject: `Subject ${id}`,
  snippet: '',
  date,
});

/** An in-memory Gmail with the behaviours that sync depends on: history, drafts, and failing on demand. */
export class FakeGmail {
  messages = new Map<string, MessageSummary>();
  history: { kind: 'changed' | 'deleted'; id: string }[] = [];
  oldestHistory = 0;
  drafts = new Map<string, string>();
  sent: string[] = [];
  calls: string[] = [];
  account = 'me@x.test';
  /** Runs before a call takes effect. Throw here for a request that never arrived. */
  before: (call: string) => void | Promise<void> = () => {};
  /** Runs after a call takes effect. Throw here for a reply that got lost. */
  after: (call: string) => void | Promise<void> = () => {};

  put(message: MessageSummary) {
    this.messages.set(message.id, message);
    this.history.push({ kind: 'changed', id: message.id });
  }

  remove(id: string) {
    this.messages.delete(id);
    this.history.push({ kind: 'deleted', id });
  }

  changeLabels(id: string, change: LabelChange) {
    this.put(applyLabelChange(this.find(id), change));
  }

  goOffline() {
    this.before = () => {
      throw new NetworkError('offline');
    };
  }

  goOnline() {
    this.before = this.after = () => {};
  }

  private find(id: string): MessageSummary {
    const message = this.messages.get(id);
    if (!message) throw new GmailError(404, 'notFound', 'Not found');
    return message;
  }

  private async call<T>(name: string, action: () => T): Promise<T> {
    this.calls.push(name);
    await this.before(name);
    const result = action();
    await this.after(name);
    return result;
  }

  client: GmailClient = {
    getProfile: () =>
      this.call('getProfile', () => ({ emailAddress: this.account, historyId: String(this.history.length) })),

    getUnreadCount: () =>
      this.call(
        'getUnreadCount',
        () => [...this.messages.values()].filter((m) => ['INBOX', 'UNREAD'].every((l) => m.labelIds.includes(l))).length,
      ),

    listIds: ({ labelIds, search }, pageToken) =>
      this.call('listIds', () => {
        const before = Number(search.match(/^before:(\d+)$/)?.[1] ?? Infinity);
        const all = [...this.messages.values()]
          .filter((m) => labelIds.every((label) => m.labelIds.includes(label)))
          .filter((m) => m.date / 1000 < before)
          .filter((m) => !search || search.startsWith('before:') || m.subject.includes(search))
          .sort((a, b) => b.date - a.date);
        const start = Number(pageToken ?? 0);
        const end = start + 20;
        return {
          ids: all.slice(start, end).map((m) => m.id),
          nextPageToken: end < all.length ? String(end) : undefined,
        };
      }),

    getHistory: (startHistoryId) =>
      this.call('getHistory', () => {
        if (Number(startHistoryId) < this.oldestHistory) throw new GmailError(404, 'notFound', 'Too old');
        const records = this.history.slice(Number(startHistoryId));
        const idsOf = (kind: string) => records.filter((record) => record.kind === kind).map((record) => record.id);
        return {
          changedIds: idsOf('changed'),
          deletedIds: idsOf('deleted'),
          historyId: String(this.history.length),
          nextPageToken: undefined,
        };
      }),

    getSummary: (id) => this.call('getSummary', () => this.messages.get(id) ?? null),

    getMessage: (id) =>
      this.call('getMessage', () => {
        const summary = this.messages.get(id);
        if (!summary) return null;
        const body = { html: null, text: `Body ${id}`, attachments: [], replyTo: [], messageId: '', references: '' };
        return { summary, body };
      }),

    changeLabels: (id, change) => this.call('changeLabels', () => this.changeLabels(id, change)),

    createDraft: (raw) =>
      this.call('createDraft', () => {
        const id = `draft${this.drafts.size + this.sent.length + 1}`;
        this.drafts.set(id, raw);
        return id;
      }),

    sendDraft: (id, raw) =>
      this.call('sendDraft', () => {
        if (!this.drafts.delete(id)) throw new GmailError(404, 'notFound', 'Draft not found');
        const [, body] = Buffer.from(raw, 'base64url').toString().split('\r\n\r\n');
        this.sent.push(Buffer.from(body, 'base64').toString());
      }),

    deleteDraft: (id) => this.call('deleteDraft', () => void this.drafts.delete(id)),
  };
}
