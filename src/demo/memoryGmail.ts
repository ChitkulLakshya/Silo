import { parseAddressList } from '../gmail/address';
import { GmailClient, GmailError, MessageQuery } from '../gmail/client';
import { applyLabelChange, LabelChange } from '../gmail/labels';
import { decodeBase64Url } from '../gmail/text';
import { Address, MessageBody, MessageSummary } from '../gmail/types';

const PAGE_SIZE = 20;

export const textBody = (text: string): MessageBody => ({
  html: null,
  text,
  attachments: [],
  inlineImages: [],
  replyTo: [],
  messageId: '',
  references: '',
});

const decodeWords = (value: string) =>
  value
    .replace(/\?= =\?/g, '?==?') // space between encoded words is not part of the text
    .replace(/=\?UTF-8\?B\?([^?]*)\?=/g, (_match, data: string) => decodeBase64Url(data));

/** Reads back what buildRawMessage wrote. Not a general mail parser. */
function readRawMessage(raw: string): { to: Address[]; subject: string; text: string } {
  const [head, body] = decodeBase64Url(raw).split('\r\n\r\n');
  const headers = head.replace(/\r\n /g, ' ');
  const header = (name: string) => headers.match(new RegExp(`^${name}: (.*)$`, 'm'))?.[1] ?? '';
  return {
    // Split before decoding: a decoded name may itself contain a comma.
    to: parseAddressList(header('To')).map(({ name, email }) => ({ name: decodeWords(name), email })),
    subject: decodeWords(header('Subject')),
    text: decodeBase64Url(body.replace(/\s/g, '')),
  };
}

/**
 * Gmail, reduced to what Silo uses and kept in memory. It stands in for the server in demo mode
 * and in the sync tests, so the store, the sync engine and the screens are the real ones in both.
 */
export class MemoryGmail {
  readonly messages = new Map<string, MessageSummary>();
  private readonly bodies = new Map<string, MessageBody>();
  private readonly files = new Map<string, Map<string, string>>();
  protected readonly history: { kind: 'changed' | 'deleted'; id: string }[] = [];
  protected oldestHistory = 0;
  readonly drafts = new Set<string>();
  private nextId = 1;

  constructor(readonly account: string) {}

  put(message: MessageSummary, body: MessageBody = textBody(''), files = new Map<string, string>()) {
    this.messages.set(message.id, message);
    this.files.set(message.id, files);
    this.bodies.set(message.id, body);
    this.history.push({ kind: 'changed', id: message.id });
  }

  remove(id: string) {
    this.messages.delete(id);
    this.bodies.delete(id);
    this.history.push({ kind: 'deleted', id });
  }

  changeLabels(id: string, change: LabelChange) {
    const message = this.messages.get(id);
    if (!message) throw new GmailError(404, 'notFound', 'Not found');
    this.messages.set(id, applyLabelChange(message, change));
    this.history.push({ kind: 'changed', id });
  }

  /** Every request passes through here, so subclasses can delay it or make it fail. */
  protected async handle<T>(_name: string, action: () => T): Promise<T> {
    return action();
  }

  protected deliver(raw: string, threadId?: string) {
    const { to, subject, text } = readRawMessage(raw);
    const id = `sent-${this.nextId++}`;
    this.put(
      {
        id,
        threadId: threadId ?? id,
        labelIds: ['SENT'],
        from: { name: '', email: this.account },
        to,
        subject,
        snippet: text.replace(/\s+/g, ' ').trim().slice(0, 120),
        date: Date.now(),
      },
      textBody(text),
    );
  }

  private find({ labelIds, search }: MessageQuery): MessageSummary[] {
    const before = search.match(/^before:(\d+)$/)?.[1];
    const words = before ? [] : search.toLowerCase().split(/\s+/).filter(Boolean);
    return [...this.messages.values()]
      .filter((message) => {
        const { from, to, subject } = message;
        const body = this.bodies.get(message.id);
        const text = [subject, ...[from, ...to].map((a) => `${a.name} ${a.email}`), body?.text ?? body?.html ?? '']
          .join('\n')
          .toLowerCase();
        return (
          !message.labelIds.includes('TRASH') &&
          labelIds.every((label) => message.labelIds.includes(label)) &&
          (!before || message.date / 1000 < Number(before)) &&
          words.every((word) => text.includes(word))
        );
      })
      .sort((a, b) => b.date - a.date);
  }

  readonly client: GmailClient = {
    getProfile: () =>
      this.handle('getProfile', () => ({ emailAddress: this.account, historyId: String(this.history.length) })),

    getUnreadCount: () =>
      this.handle('getUnreadCount', () => this.find({ labelIds: ['INBOX', 'UNREAD'], search: '' }).length),

    listIds: (query, pageToken) =>
      this.handle('listIds', () => {
        const found = this.find(query);
        const start = Number(pageToken ?? 0);
        const end = start + PAGE_SIZE;
        return {
          ids: found.slice(start, end).map((message) => message.id),
          nextPageToken: end < found.length ? String(end) : undefined,
        };
      }),

    getHistory: (startHistoryId) =>
      this.handle('getHistory', () => {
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

    getSummary: (id) => this.handle('getSummary', () => this.messages.get(id) ?? null),

    getMessage: (id) =>
      this.handle('getMessage', () => {
        const summary = this.messages.get(id);
        const body = this.bodies.get(id);
        return summary && body ? { summary, body } : null;
      }),

    getFiles: (id) => this.handle('getFiles', () => this.files.get(id) ?? new Map<string, string>()),

    changeLabels: (id, change) => this.handle('changeLabels', () => this.changeLabels(id, change)),

    createDraft: () =>
      this.handle('createDraft', () => {
        const id = `draft-${this.nextId++}`;
        this.drafts.add(id);
        return id;
      }),

    sendDraft: (id, raw, threadId) =>
      this.handle('sendDraft', () => {
        if (!this.drafts.delete(id)) throw new GmailError(404, 'notFound', 'Draft not found');
        this.deliver(raw, threadId);
      }),

    deleteDraft: (id) => this.handle('deleteDraft', () => void this.drafts.delete(id)),
  };
}
