import { Draft } from '../gmail/compose';
import { applyLabelChange, LabelChange } from '../gmail/labels';
import { MessageBody, MessageDetail, MessageSummary } from '../gmail/types';
import { SqlDatabase, SqlValue } from './sql';

/** Each entry upgrades the schema by one version. Append only: devices remember where they got to. */
const MIGRATIONS = [
  `
  CREATE TABLE messages (
    id TEXT PRIMARY KEY NOT NULL,
    date INTEGER NOT NULL,
    summary TEXT NOT NULL,          -- MessageSummary as JSON, without labels
    body TEXT,                      -- MessageBody as JSON; NULL until downloaded
    search_text TEXT NOT NULL
  );
  CREATE INDEX messages_by_date ON messages (date DESC);

  CREATE TABLE message_labels (
    label TEXT NOT NULL,
    message_id TEXT NOT NULL,
    PRIMARY KEY (label, message_id)
  ) WITHOUT ROWID;
  CREATE INDEX labels_by_message ON message_labels (message_id);

  -- How far back each mailbox has been loaded. Older messages may be saved too (from search,
  -- say), but listing them would leave unexplained gaps.
  CREATE TABLE mailboxes (
    name TEXT PRIMARY KEY NOT NULL,
    loaded_back_to INTEGER NOT NULL,
    is_complete INTEGER NOT NULL
  );

  CREATE TABLE label_changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id TEXT NOT NULL,
    change TEXT NOT NULL,
    action TEXT                     -- completes "Could not ..." if Gmail refuses
  );

  CREATE TABLE outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    draft TEXT NOT NULL,
    problem TEXT,                   -- set while on hold; NULL when ready to send
    gmail_draft_id TEXT,
    send_attempted INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  `,
  // Bodies saved before attachments could be opened do not say where their files are. They download again.
  'UPDATE messages SET body = NULL',
];

export interface PendingLabelChange {
  id: number;
  messageId: string;
  change: LabelChange;
  action: string | null;
}

export interface OutboxItem {
  id: number;
  draft: Draft;
  /** Why the message is on hold, or null when it is ready to send. */
  problem: string | null;
  gmailDraftId: string | null;
  /** Gmail may already have sent this one, so it can no longer be edited or discarded. */
  sendAttempted: boolean;
}

export interface MailboxView {
  messages: MessageSummary[];
  /** False until the mailbox has been fetched for the first time. */
  isLoaded: boolean;
  isComplete: boolean;
}

export interface MailboxPage {
  labelIds: string[];
  messages: MessageSummary[];
  isLastPage: boolean;
}

interface MessageRow {
  summary: string;
  body?: string | null;
  labels: string | null;
}

interface OutboxRow {
  id: number;
  draft: string;
  problem: string | null;
  gmail_draft_id: string | null;
  send_attempted: number;
}

const SUMMARY_COLUMNS =
  'm.summary, (SELECT group_concat(l.label, char(10)) FROM message_labels l WHERE l.message_id = m.id) AS labels';

const placeholders = (values: unknown[]) => values.map(() => '?').join(', ');
const mailboxName = (labelIds: string[]) => [...labelIds].sort().join('+');
const isUnreadInInbox = ({ labelIds }: MessageSummary) => labelIds.includes('INBOX') && labelIds.includes('UNREAD');

const toSummary = (row: MessageRow): MessageSummary => ({
  ...JSON.parse(row.summary),
  labelIds: row.labels ? row.labels.split('\n') : [],
});

const toOutboxItem = (row: OutboxRow): OutboxItem => ({
  id: row.id,
  draft: JSON.parse(row.draft),
  problem: row.problem,
  gmailDraftId: row.gmail_draft_id,
  sendAttempted: row.send_attempted === 1,
});

/**
 * All mail on this device. Screens read only from here; SyncEngine keeps it in step with Gmail.
 * A change made by the user updates the mail and queues the work for Gmail in one transaction,
 * so neither can happen without the other, even if the app is killed.
 */
export class MailStore {
  private listeners = new Set<() => void>();
  private writes: Promise<unknown> = Promise.resolve();

  private constructor(private readonly db: SqlDatabase) {}

  static async open(db: SqlDatabase): Promise<MailStore> {
    const [{ user_version: version }] = await db.all<{ user_version: number }>('PRAGMA user_version');
    for (let next = version; next < MIGRATIONS.length; next++) {
      await db.exec(`BEGIN; ${MIGRATIONS[next]}; PRAGMA user_version = ${next + 1}; COMMIT;`);
    }
    return new MailStore(db);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Runs a transaction. They share one connection, so they must take turns. */
  private write<T>(task: () => Promise<T>): Promise<T> {
    const result = this.writes.then(async () => {
      await this.db.exec('BEGIN IMMEDIATE');
      try {
        const value = await task();
        await this.db.exec('COMMIT');
        return value;
      } catch (error) {
        await this.db.exec('ROLLBACK').catch(() => {});
        throw error;
      }
    });
    this.writes = result.catch(() => {});
    return result.then((value) => {
      this.listeners.forEach((listener) => listener());
      return value;
    });
  }

  // --- Account and sync position

  private async getMeta(key: string): Promise<string | null> {
    const [row] = await this.db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
    return row?.value ?? null;
  }

  private setMeta(key: string, value: string) {
    return this.db.run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, value]);
  }

  getAccount = () => this.getMeta('account');
  getHistoryId = () => this.getMeta('historyId');

  async getUnreadCount(): Promise<number | null> {
    const value = await this.getMeta('unread');
    return value === null ? null : Number(value);
  }

  setUnreadCount(count: number) {
    return this.write(() => this.setMeta('unread', String(count)));
  }

  /** Claims the store for an account, first erasing anything that belongs to another one. */
  setAccount(email: string) {
    return this.write(async () => {
      const current = await this.getAccount();
      if (current === email) return;
      // With no account yet, anything here was written in this session and must stay.
      if (current !== null) await this.eraseTables();
      await this.setMeta('account', email);
    });
  }

  erase() {
    return this.write(() => this.eraseTables());
  }

  private eraseTables() {
    return this.db.exec(
      ['messages', 'message_labels', 'mailboxes', 'label_changes', 'outbox', 'meta']
        .map((table) => `DELETE FROM ${table};`)
        .join(' '),
    );
  }

  // --- Reading

  async getMailbox(labelIds: string[], limit: number): Promise<MailboxView> {
    const [mailbox] = await this.db.all<{ loaded_back_to: number; is_complete: number }>(
      'SELECT loaded_back_to, is_complete FROM mailboxes WHERE name = ?',
      [mailboxName(labelIds)],
    );
    if (!mailbox) return { messages: [], isLoaded: false, isComplete: false };

    const rows = await this.db.all<MessageRow>(
      `SELECT ${SUMMARY_COLUMNS} FROM messages m
       WHERE m.date >= ?
         AND (SELECT count(*) FROM message_labels l
              WHERE l.message_id = m.id AND l.label IN (${placeholders(labelIds)})) = ?
       ORDER BY m.date DESC, m.id LIMIT ?`,
      [mailbox.is_complete ? 0 : mailbox.loaded_back_to, ...labelIds, labelIds.length, limit],
    );
    return { messages: rows.map(toSummary), isLoaded: true, isComplete: mailbox.is_complete === 1 };
  }

  async getMailboxPosition(labelIds: string[]) {
    const [row] = await this.db.all<{ loaded_back_to: number; is_complete: number }>(
      'SELECT loaded_back_to, is_complete FROM mailboxes WHERE name = ?',
      [mailboxName(labelIds)],
    );
    return row ? { loadedBackTo: row.loaded_back_to, isComplete: row.is_complete === 1 } : null;
  }

  async getMessage(id: string): Promise<{ summary: MessageSummary; detail: MessageDetail | null } | null> {
    const [row] = await this.db.all<MessageRow>(`SELECT ${SUMMARY_COLUMNS}, m.body FROM messages m WHERE m.id = ?`, [
      id,
    ]);
    if (!row) return null;
    const summary = toSummary(row);
    return { summary, detail: row.body ? { ...summary, ...(JSON.parse(row.body) as MessageBody) } : null };
  }

  async getMessages(ids: string[]): Promise<MessageSummary[]> {
    const rows = await this.db.all<MessageRow>(
      `SELECT ${SUMMARY_COLUMNS} FROM messages m
       WHERE m.id IN (SELECT value FROM json_each(?))
         AND NOT EXISTS (SELECT 1 FROM message_labels l WHERE l.message_id = m.id AND l.label = 'TRASH')
       ORDER BY m.date DESC, m.id`,
      [JSON.stringify(ids)],
    );
    return rows.map(toSummary);
  }

  /** Finds saved messages containing every word. Gmail's own search takes over when online. */
  async search(text: string): Promise<MessageSummary[]> {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const rows = await this.db.all<MessageRow>(
      `SELECT ${SUMMARY_COLUMNS} FROM messages m
       WHERE ${words.map(() => 'instr(m.search_text, ?) > 0').join(' AND ')}
         AND NOT EXISTS (SELECT 1 FROM message_labels l
                         WHERE l.message_id = m.id AND l.label IN ('TRASH', 'SPAM'))
       ORDER BY m.date DESC, m.id LIMIT 100`,
      words,
    );
    return rows.map(toSummary);
  }

  async getInboxIdsWithoutBody(newest: number): Promise<string[]> {
    const rows = await this.db.all<{ id: string; has_body: number }>(
      `SELECT m.id, m.body IS NOT NULL AS has_body FROM messages m
       JOIN message_labels l ON l.message_id = m.id AND l.label = 'INBOX'
       ORDER BY m.date DESC LIMIT ?`,
      [newest],
    );
    return rows.filter((row) => !row.has_body).map((row) => row.id);
  }

  // --- Writing what Gmail reported

  private async putLabels(id: string, labelIds: string[]) {
    await this.db.run('DELETE FROM message_labels WHERE message_id = ?', [id]);
    for (const label of new Set(labelIds)) {
      await this.db.run('INSERT INTO message_labels (label, message_id) VALUES (?, ?)', [label, id]);
    }
  }

  private async putMessage(incoming: MessageSummary) {
    // Changes Gmail has not heard about yet still apply on top of what it reports.
    let message = incoming;
    for (const pending of await this.getLabelChanges(incoming.id)) message = applyLabelChange(message, pending.change);

    const { labelIds, ...summary } = message;
    const { from, to, subject, snippet } = summary;
    const people = [from, ...to].map(({ name, email }) => `${name} ${email}`);
    await this.db.run(
      `INSERT INTO messages (id, date, summary, search_text) VALUES (?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET date = excluded.date, summary = excluded.summary`,
      [message.id, message.date, JSON.stringify(summary), [subject, snippet, ...people].join('\n').toLowerCase()],
    );
    await this.putLabels(message.id, labelIds);
  }

  private async removeMessage(id: string) {
    await this.db.run('DELETE FROM messages WHERE id = ?', [id]);
    await this.db.run('DELETE FROM message_labels WHERE message_id = ?', [id]);
    await this.db.run('DELETE FROM label_changes WHERE message_id = ?', [id]);
  }

  private async putPage({ labelIds, messages, isLastPage }: MailboxPage) {
    for (const message of messages) await this.putMessage(message);
    const name = mailboxName(labelIds);
    const position = await this.getMailboxPosition(labelIds);
    const oldest = Math.min(position?.loadedBackTo ?? Infinity, ...messages.map((message) => message.date));
    await this.db.run('INSERT OR REPLACE INTO mailboxes (name, loaded_back_to, is_complete) VALUES (?, ?, ?)', [
      name,
      Number.isFinite(oldest) ? oldest : 0,
      isLastPage ? 1 : 0,
    ]);
  }

  saveMessages(messages: MessageSummary[]) {
    return this.write(async () => {
      for (const message of messages) await this.putMessage(message);
    });
  }

  savePage(page: MailboxPage) {
    return this.write(() => this.putPage(page));
  }

  saveChanges(changes: { saved: MessageSummary[]; deletedIds: string[]; historyId: string }) {
    return this.write(async () => {
      for (const message of changes.saved) await this.putMessage(message);
      for (const id of changes.deletedIds) await this.removeMessage(id);
      await this.setMeta('historyId', changes.historyId);
    });
  }

  /** Starts over from a fresh first page, keeping what was already downloaded for it. */
  replaceAll(page: MailboxPage, historyId: string) {
    return this.write(async () => {
      const keep = JSON.stringify(page.messages.map((message) => message.id));
      const stale = `NOT IN (SELECT value FROM json_each(?) UNION SELECT message_id FROM label_changes)`;
      await this.db.run(`DELETE FROM messages WHERE id ${stale}`, [keep]);
      await this.db.run(`DELETE FROM message_labels WHERE message_id ${stale}`, [keep]);
      await this.db.run('DELETE FROM mailboxes');
      await this.putPage(page);
      await this.setMeta('historyId', historyId);
    });
  }

  saveBody(id: string, body: MessageBody) {
    return this.write(() =>
      this.db.run("UPDATE messages SET body = ?, search_text = search_text || char(10) || ? WHERE id = ? AND body IS NULL", [
        JSON.stringify(body),
        (body.text ?? '').toLowerCase(),
        id,
      ]),
    );
  }

  deleteMessage(id: string) {
    return this.write(() => this.removeMessage(id));
  }

  // --- Changes waiting for Gmail

  /** Resolves false if the message is no longer here. */
  changeLabels(messageId: string, change: LabelChange, action: string | null): Promise<boolean> {
    return this.write(async () => {
      const [row] = await this.db.all<MessageRow>(`SELECT ${SUMMARY_COLUMNS} FROM messages m WHERE m.id = ?`, [
        messageId,
      ]);
      if (!row) return false;
      const before = toSummary(row);
      const after = applyLabelChange(before, change);
      await this.putLabels(messageId, after.labelIds);
      await this.db.run('INSERT INTO label_changes (message_id, change, action) VALUES (?, ?, ?)', [
        messageId,
        JSON.stringify(change),
        action,
      ]);

      const unread = await this.getUnreadCount();
      const difference = Number(isUnreadInInbox(after)) - Number(isUnreadInInbox(before));
      if (unread !== null) await this.setMeta('unread', String(Math.max(0, unread + difference)));
      return true;
    });
  }

  async getLabelChanges(messageId?: string): Promise<PendingLabelChange[]> {
    const filter: [string, SqlValue[]] = messageId === undefined ? ['', []] : ['WHERE message_id = ?', [messageId]];
    const rows = await this.db.all<{ id: number; message_id: string; change: string; action: string | null }>(
      `SELECT * FROM label_changes ${filter[0]} ORDER BY id`,
      filter[1],
    );
    return rows.map((row) => ({
      id: row.id,
      messageId: row.message_id,
      change: JSON.parse(row.change),
      action: row.action,
    }));
  }

  removeLabelChange(id: number) {
    return this.write(() => this.db.run('DELETE FROM label_changes WHERE id = ?', [id]));
  }

  async getOutbox(): Promise<OutboxItem[]> {
    return (await this.db.all<OutboxRow>('SELECT * FROM outbox ORDER BY id')).map(toOutboxItem);
  }

  async getOutboxItem(id: number): Promise<OutboxItem | null> {
    const [row] = await this.db.all<OutboxRow>('SELECT * FROM outbox WHERE id = ?', [id]);
    return row ? toOutboxItem(row) : null;
  }

  /** Queues a message, or puts an edited one back in the queue. */
  queueMessage(draft: Draft, editedId?: number) {
    return this.write(async () => {
      const json = JSON.stringify(draft);
      const updated =
        editedId !== undefined &&
        (await this.db.run('UPDATE outbox SET draft = ?, problem = NULL WHERE id = ? AND send_attempted = 0', [
          json,
          editedId,
        ]));
      if (!updated) await this.db.run('INSERT INTO outbox (draft) VALUES (?)', [json]);
    });
  }

  /** Resolves false if it is too late, because sending has started. */
  async holdMessage(id: number, problem: string): Promise<boolean> {
    const changed = await this.write(() =>
      this.db.run('UPDATE outbox SET problem = ? WHERE id = ? AND send_attempted = 0', [problem, id]),
    );
    return changed > 0;
  }

  async discardMessage(id: number): Promise<boolean> {
    return (await this.write(() => this.db.run('DELETE FROM outbox WHERE id = ? AND send_attempted = 0', [id]))) > 0;
  }

  /** Resolves false if the message was discarded meanwhile. */
  async setGmailDraftId(id: number, gmailDraftId: string): Promise<boolean> {
    return (await this.write(() => this.db.run('UPDATE outbox SET gmail_draft_id = ? WHERE id = ?', [gmailDraftId, id]))) > 0;
  }

  /** Records that sending is about to start, and returns the final text to send. */
  startSending(id: number): Promise<OutboxItem | null> {
    return this.write(async () => {
      const changed = await this.db.run('UPDATE outbox SET send_attempted = 1 WHERE id = ? AND problem IS NULL', [id]);
      return changed ? this.getOutboxItem(id) : null;
    });
  }

  /** Gmail definitely did not send it, so the user may edit it again. */
  rejectMessage(id: number, problem: string) {
    return this.write(() =>
      this.db.run('UPDATE outbox SET send_attempted = 0, gmail_draft_id = NULL, problem = ? WHERE id = ?', [problem, id]),
    );
  }

  removeSentMessage(id: number) {
    return this.write(() => this.db.run('DELETE FROM outbox WHERE id = ?', [id]));
  }
}
