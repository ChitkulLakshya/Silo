import { MemoryGmail, textBody } from '../demo/memoryGmail';
import { NetworkError } from '../gmail/client';
import { MessageBody, MessageSummary } from '../gmail/types';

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

/** An in-memory Gmail that records requests and fails on demand. */
export class FakeGmail extends MemoryGmail {
  calls: string[] = [];
  /** Runs before a call takes effect. Throw here for a request that never arrived. */
  before: (call: string) => void | Promise<void> = () => {};
  /** Runs after a call takes effect. Throw here for a reply that got lost. */
  after: (call: string) => void | Promise<void> = () => {};

  constructor() {
    super('me@x.test');
  }

  put(message: MessageSummary, body: MessageBody = textBody(`Body ${message.id}`)) {
    super.put(message, body);
  }

  get sent(): string[] {
    const sent = [...this.messages.values()].filter((message) => message.labelIds.includes('SENT'));
    return sent.map((message) => message.snippet);
  }

  expireHistory() {
    this.oldestHistory = this.history.length;
  }

  goOffline() {
    this.before = () => {
      throw new NetworkError('offline');
    };
  }

  goOnline() {
    this.before = this.after = () => {};
  }

  protected async handle<T>(name: string, action: () => T): Promise<T> {
    this.calls.push(name);
    await this.before(name);
    const result = action();
    await this.after(name);
    return result;
  }
}
