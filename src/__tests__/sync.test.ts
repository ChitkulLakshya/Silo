import initSqlJs, { Database } from 'sql.js';
import { GmailError, NetworkError } from '../gmail/client';
import { fromSqlJs } from '../mail/sqlJs';
import { MailStore } from '../mail/store';
import { SessionStoppedError, SyncEngine } from '../mail/sync';
import { FakeGmail, makeMessage } from './fakeGmail';

const INBOX = ['INBOX'];
const draft = (body: string) => ({ to: 'a@x.test', subject: 'Hi', body });

let gmail: FakeGmail;
let database: Database;
let store: MailStore;
let sync: SyncEngine;
const onFailure = jest.fn();

/** What the app does when it launches with an existing database. */
async function launch() {
  store = await MailStore.open(fromSqlJs(database));
  sync = new SyncEngine(gmail.client, store, onFailure);
}

const inboxIds = async (limit = 100) => (await store.getMailbox(INBOX, limit)).messages.map((m) => m.id);
const labelsOf = async (id: string) => (await store.getMessage(id))?.summary.labelIds;
/** Lets work that sync() starts without waiting for, such as downloading bodies, finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

beforeEach(async () => {
  onFailure.mockReset();
  gmail = new FakeGmail();
  for (let i = 0; i < 3; i++) gmail.put(makeMessage(`m${i}`, (100 - i) * 1000, ['INBOX', 'UNREAD']));
  database = new (await initSqlJs()).Database();
  await launch();
});

describe('receiving', () => {
  it('makes the inbox readable offline, bodies included, even after a restart', async () => {
    await sync.sync();
    await settle();
    gmail.goOffline();
    await launch();
    expect(await inboxIds()).toEqual(['m0', 'm1', 'm2']);
    expect((await store.getMessage('m1'))?.detail?.text).toBe('Body m1');
    expect(await store.getUnreadCount()).toBe(3);
  });

  it('afterwards fetches only what changed', async () => {
    await sync.sync();
    await settle();
    gmail.put(makeMessage('new', 200_000));
    gmail.changeLabels('m0', { remove: ['INBOX'] });
    gmail.remove('m2');
    gmail.calls = [];
    await sync.sync();
    expect(await inboxIds()).toEqual(['new', 'm1']);
    expect(gmail.calls.filter((call) => call === 'getSummary')).toHaveLength(2);
    expect(gmail.calls).not.toContain('listIds');
  });

  it('starts over when Gmail no longer has the history, dropping mail deleted meanwhile', async () => {
    await sync.sync();
    await settle();
    gmail.remove('m1');
    gmail.expireHistory();
    await sync.sync();
    expect(await inboxIds()).toEqual(['m0', 'm2']);
    expect((await store.getMessage('m0'))?.detail).not.toBeNull();
  });

  it('reports being offline, keeps saved mail, and recovers', async () => {
    await sync.sync();
    gmail.goOffline();
    await sync.sync();
    expect(sync.getStatus()).toEqual({ isSyncing: false, problem: 'offline' });
    expect(await inboxIds()).toHaveLength(3);
    gmail.goOnline();
    await sync.sync();
    expect(sync.getStatus().problem).toBeNull();
  });
});

describe('older mail', () => {
  beforeEach(async () => {
    for (let i = 3; i < 50; i++) gmail.put(makeMessage(`m${i}`, (100 - i) * 1000));
    await sync.sync();
  });

  it('loads page by page to the end without gaps or repeats', async () => {
    expect(await inboxIds()).toHaveLength(20);
    await sync.loadOlder(INBOX);
    await sync.loadOlder(INBOX);
    expect(await inboxIds()).toEqual(Array.from({ length: 50 }, (_, i) => `m${i}`));
    expect((await store.getMailbox(INBOX, 100)).isComplete).toBe(true);
  });

  it('gets past more messages in one second than fit on a page', async () => {
    for (let i = 0; i < 45; i++) gmail.put(makeMessage(`same${i}`, 81_000 + i));
    await settle();
    await store.erase();
    await sync.sync();
    for (let i = 0; i < 6; i++) await sync.loadOlder(INBOX);
    expect(await inboxIds(200)).toHaveLength(95);
  });

  it('does not list a stray old message from search until the inbox reaches it', async () => {
    await sync.search('Subject m45');
    expect(await store.getMessage('m45')).not.toBeNull();
    expect(await inboxIds()).not.toContain('m45');
  });
});

describe('changes made offline', () => {
  beforeEach(async () => {
    await sync.sync();
    await settle();
    gmail.goOffline();
  });

  it('shows at once, survives a restart, and reaches Gmail later', async () => {
    await store.changeLabels('m0', { remove: ['INBOX'] }, 'archive this email');
    await sync.sync();
    await launch();
    expect(await inboxIds()).toEqual(['m1', 'm2']);
    expect(await store.getUnreadCount()).toBe(2);

    gmail.goOnline();
    await sync.sync();
    expect(gmail.messages.get('m0')?.labelIds).toEqual(['UNREAD']);
    expect(await store.getLabelChanges()).toEqual([]);
  });

  it('keeps a change made elsewhere to the same message', async () => {
    await store.changeLabels('m0', { remove: ['UNREAD'] }, null);
    gmail.changeLabels('m0', { add: ['STARRED'] });
    gmail.goOnline();
    await sync.sync();
    expect((await labelsOf('m0'))?.sort()).toEqual(['INBOX', 'STARRED']);
  });

  it('undoes a change that Gmail refuses, and says so', async () => {
    await store.changeLabels('m0', { remove: ['INBOX'] }, 'archive this email');
    gmail.before = (call) => {
      if (call === 'changeLabels') throw new GmailError(400, 'invalid', 'No.');
    };
    await sync.sync();
    expect(await inboxIds()).toContain('m0');
    expect(onFailure).toHaveBeenCalledWith('Could not archive this email. No.');
    expect(await store.getLabelChanges()).toEqual([]);
  });
});

it('is not undone by a response that was already on its way', async () => {
  await sync.sync();
  await settle();
  gmail.changeLabels('m0', { add: ['STARRED'] });
  // The user archives while the older state of the message is being downloaded.
  gmail.after = async (call) => {
    if (call !== 'getSummary') return;
    gmail.after = () => {};
    await store.changeLabels('m0', { remove: ['INBOX'] }, null);
  };
  await sync.sync();
  expect(await inboxIds()).not.toContain('m0');
  await sync.sync();
  expect(gmail.messages.get('m0')?.labelIds).not.toContain('INBOX');
  expect(await labelsOf('m0')).toContain('STARRED');
});

describe('sending', () => {
  it('waits in the outbox while offline, then sends once', async () => {
    gmail.goOffline();
    await store.queueMessage(draft('hello'));
    await sync.sync();
    expect(await store.getOutbox()).toHaveLength(1);
    gmail.goOnline();
    await sync.sync();
    await sync.sync();
    expect(gmail.sent).toEqual(['hello']);
    expect(await store.getOutbox()).toEqual([]);
  });

  it.each(['createDraft', 'sendDraft'])('never sends twice when the reply to %s is lost', async (lost) => {
    await store.queueMessage(draft('hello'));
    gmail.after = (call) => {
      if (call === lost) throw new NetworkError('connection dropped');
    };
    await sync.sync();
    gmail.goOnline();
    await launch(); // and the app was killed in between
    await sync.sync();
    expect(gmail.sent).toEqual(['hello']);
    expect(await store.getOutbox()).toEqual([]);
  });

  it('still sends when the request itself never arrived', async () => {
    await store.queueMessage(draft('hello'));
    gmail.before = (call) => {
      if (call === 'sendDraft') throw new NetworkError('connection dropped');
    };
    await sync.sync();
    const [item] = await store.getOutbox();
    expect(await store.holdMessage(item.id, 'editing')).toBe(false); // it might have gone out
    gmail.goOnline();
    await sync.sync();
    expect(gmail.sent).toEqual(['hello']);
  });

  it('keeps a rejected message for fixing, and does not let it block others', async () => {
    await store.queueMessage(draft('bad'));
    await store.queueMessage(draft('good'));
    let refuse = true;
    gmail.before = (call) => {
      if (call !== 'sendDraft' || !refuse) return;
      refuse = false;
      throw new GmailError(400, 'invalidArgument', 'Invalid To header');
    };
    await sync.sync();
    expect(gmail.sent).toEqual(['good']);
    const [item] = await store.getOutbox();
    expect(item).toMatchObject({ problem: 'Invalid To header', sendAttempted: false });

    await store.queueMessage(draft('fixed'), item.id);
    await sync.sync();
    expect(gmail.sent).toEqual(['good', 'fixed']);
    expect(gmail.drafts.size).toBe(0);
  });

  it('sends the edited text, or nothing if discarded, when that happens at the last moment', async () => {
    await store.queueMessage(draft('first'));
    await store.queueMessage(draft('second'));
    const [first, second] = await store.getOutbox();
    let created = 0;
    gmail.after = async (call) => {
      if (call !== 'createDraft') return;
      if (++created === 1) await store.queueMessage(draft('edited'), first.id);
      else await store.discardMessage(second.id);
    };
    await sync.sync();
    expect(gmail.sent).toEqual(['edited']);
    expect(gmail.drafts.size).toBe(0);
  });
});

describe('accounts', () => {
  it('erases everything when a different account signs in, and nothing for the same one', async () => {
    await sync.sync();
    await store.queueMessage(draft('unsent'));
    await store.setAccount('me@x.test');
    expect(await inboxIds()).toHaveLength(3);
    expect(await store.getOutbox()).toHaveLength(1);

    await store.setAccount('other@x.test');
    expect(await inboxIds()).toEqual([]);
    expect(await store.search('subject')).toEqual([]);
    expect(await store.getOutbox()).toEqual([]);
    expect(await store.getHistoryId()).toBeNull();
  });

  it('writes nothing after the session stops, even with a request in flight', async () => {
    gmail.after = async (call) => {
      if (call !== 'getSummary') return;
      sync.stop();
      await store.erase();
    };
    await sync.sync();
    expect(await inboxIds()).toEqual([]);
    expect(await store.getAccount()).toBeNull();
  });
});

it('does not hand over a file that arrives after signing out', async () => {
  gmail.after = () => sync.stop();
  await expect(sync.loadFiles('m0', ['1'])).rejects.toThrow(SessionStoppedError);
});

it('says so when a message to change is already gone', async () => {
  expect(await store.changeLabels('gone', { remove: ['INBOX'] }, null)).toBe(false);
  expect(await store.getLabelChanges()).toEqual([]);
});

it('searches saved mail by every word, including downloaded bodies', async () => {
  await sync.sync();
  await settle();
  expect((await store.search('ANN m1')).map((m) => m.id)).toEqual(['m1']);
  expect((await store.search('body m2')).map((m) => m.id)).toEqual(['m2']);
  expect(await store.search("100% '; DROP")).toEqual([]);
});
