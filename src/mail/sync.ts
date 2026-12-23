import { GmailClient, GmailError, isRetryable, NetworkError, SessionExpiredError } from '../gmail/client';
import { buildRawMessage } from '../gmail/compose';
import { MessageSummary } from '../gmail/types';
import { mapConcurrently } from '../utils/async';
import { MailStore, OutboxItem, PendingLabelChange } from './store';

const INBOX = ['INBOX'];
/** Beyond this many changes, starting over costs less of Gmail's quota than catching up. */
const MAX_CATCH_UP = 100;
/** Newest inbox messages to download in full, so they can be read offline. */
const OFFLINE_BODIES = 30;

export interface SyncStatus {
  isSyncing: boolean;
  problem: 'offline' | 'failed' | null;
}

/** Stops work that belongs to a session that has since ended. */
export class SessionStoppedError extends Error {}

const isNotFound = (error: unknown) => error instanceof GmailError && error.status === 404;

/**
 * Keeps MailStore in step with Gmail for one signed-in session.
 *
 * Everything that reads labels from Gmail or sends changes to it runs one at a time. Otherwise
 * a slow response could overwrite a change that was made, and delivered, while it was on its way.
 */
export class SyncEngine {
  private queue: Promise<unknown> = Promise.resolve();
  private waitingSync: Promise<void> | null = null;
  private isDownloadingBodies = false;
  private isStopped = false;
  private status: SyncStatus = { isSyncing: false, problem: null };
  private listeners = new Set<() => void>();

  constructor(
    private readonly gmail: GmailClient,
    private readonly store: MailStore,
    private readonly onFailure: (message: string) => void,
  ) {}

  getStatus = () => this.status;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private setStatus(status: SyncStatus) {
    this.status = status;
    this.listeners.forEach((listener) => listener());
  }

  /** After this, nothing still in flight can write to the store. */
  stop() {
    this.isStopped = true;
  }

  /** Call directly before writing anything that came from the network. */
  private assertRunning() {
    if (this.isStopped) throw new SessionStoppedError();
  }

  private exclusively<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(() => {
      this.assertRunning();
      return task();
    });
    this.queue = result.catch(() => {});
    return result;
  }

  /** Delivers waiting changes, then fetches new ones. Reports trouble through the status; never rejects. */
  sync(): Promise<void> {
    // A sync that has not started yet will pick up whatever this call is about.
    this.waitingSync ??= this.exclusively(async () => {
      this.waitingSync = null;
      this.setStatus({ ...this.status, isSyncing: true });
      await this.deliverLabelChanges();
      await this.deliverOutbox();
      await this.fetchChanges();
    }).then(
      () => {
        this.setStatus({ isSyncing: false, problem: null });
        this.downloadBodies().catch(() => {}); // a convenience; the next sync tries again
      },
      (error) => {
        this.waitingSync = null;
        if (error instanceof SessionStoppedError) return;
        const isOffline = error instanceof NetworkError;
        if (!isOffline && !(error instanceof SessionExpiredError)) console.warn('Sync failed', error);
        this.setStatus({ isSyncing: false, problem: isOffline ? 'offline' : 'failed' });
      },
    );
    return this.waitingSync;
  }

  // --- To Gmail

  private async deliverLabelChanges() {
    for (const pending of await this.store.getLabelChanges()) {
      try {
        await this.gmail.changeLabels(pending.messageId, pending.change);
      } catch (error) {
        if (!(error instanceof GmailError) || isRetryable(error)) throw error;
        await this.undoLabelChange(pending, error);
        continue;
      }
      this.assertRunning();
      await this.store.removeLabelChange(pending.id);
    }
  }

  /** Gmail refused for good: put the message back to what Gmail has. */
  private async undoLabelChange(pending: PendingLabelChange, error: GmailError) {
    const actual = error.status === 404 ? null : await this.gmail.getSummary(pending.messageId);
    this.assertRunning();
    if (!actual) {
      await this.store.deleteMessage(pending.messageId);
      return;
    }
    await this.store.removeLabelChange(pending.id);
    await this.store.saveMessages([actual]);
    if (pending.action) this.onFailure(`Could not ${pending.action}. ${error.message}`);
  }

  private async deliverOutbox() {
    for (const item of await this.store.getOutbox()) {
      if (item.problem !== null) continue;
      try {
        await this.deliverMessage(item);
      } catch (error) {
        if (!(error instanceof GmailError) || isRetryable(error)) throw error;
        this.assertRunning();
        // Editing starts from a new Gmail draft; the old one may be gone, or the cause.
        const failed = await this.store.getOutboxItem(item.id);
        if (failed?.gmailDraftId) this.gmail.deleteDraft(failed.gmailDraftId).catch(() => {});
        await this.store.rejectMessage(item.id, error.message);
        this.onFailure(`Your email to ${item.draft.to} was not sent. You can fix it in the Outbox.`);
      }
    }
  }

  /**
   * Sends through a Gmail draft so that a message can never go out twice. If the connection
   * drops after "send", there is no telling whether it worked; but Gmail deletes a draft when
   * it sends it, so trying again either sends it now or finds it gone, meaning it was sent.
   */
  private async deliverMessage(item: OutboxItem) {
    let { gmailDraftId } = item;
    if (!gmailDraftId) {
      gmailDraftId = await this.gmail.createDraft(buildRawMessage(item.draft), item.draft.threadId);
      this.assertRunning();
      if (!(await this.store.setGmailDraftId(item.id, gmailDraftId))) {
        await this.gmail.deleteDraft(gmailDraftId); // discarded while the draft was being created
        return;
      }
    }

    this.assertRunning();
    const final = await this.store.startSending(item.id);
    if (!final) return; // put on hold or discarded at the last moment

    try {
      await this.gmail.sendDraft(gmailDraftId, buildRawMessage(final.draft), final.draft.threadId);
    } catch (error) {
      if (!(isNotFound(error) && item.sendAttempted)) throw error;
    }
    this.assertRunning();
    await this.store.removeSentMessage(item.id);
  }

  // --- From Gmail

  private async fetchChanges() {
    const historyId = await this.store.getHistoryId();
    const caughtUp = historyId !== null && (await this.catchUp(historyId));
    if (!caughtUp) await this.startOver();

    const unread = await this.gmail.getUnreadCount();
    this.assertRunning();
    await this.store.setUnreadCount(unread);
  }

  /** Applies what changed since the last sync. Resolves false when Gmail no longer knows, or it is too much. */
  private async catchUp(startHistoryId: string): Promise<boolean> {
    const changed = new Set<string>();
    const deleted = new Set<string>();
    let historyId = startHistoryId;
    let pageToken: string | undefined;
    try {
      do {
        const page = await this.gmail.getHistory(startHistoryId, pageToken);
        page.changedIds.forEach((id) => changed.add(id));
        page.deletedIds.forEach((id) => deleted.add(id));
        ({ historyId, nextPageToken: pageToken } = page);
        if (changed.size > MAX_CATCH_UP) return false;
      } while (pageToken);
    } catch (error) {
      if (isNotFound(error)) return false; // Gmail keeps history for about a week
      throw error;
    }

    const toFetch = [...changed].filter((id) => !deleted.has(id));
    const fetched = await this.fetchSummaries(toFetch);
    const found = new Set(fetched.map((message) => message.id));
    toFetch.filter((id) => !found.has(id)).forEach((id) => deleted.add(id));

    this.assertRunning();
    await this.store.saveChanges({ saved: fetched, deletedIds: [...deleted], historyId });
    return true;
  }

  private async startOver() {
    // Read the position first: anything that arrives while listing is then seen twice, not missed.
    const { emailAddress, historyId } = await this.gmail.getProfile();
    this.assertRunning();
    await this.store.setAccount(emailAddress);
    const { messages, nextPageToken } = await this.fetchPage(INBOX);
    this.assertRunning();
    await this.store.replaceAll({ labelIds: INBOX, messages, isLastPage: !nextPageToken }, historyId);
  }

  private async fetchSummaries(ids: string[]): Promise<MessageSummary[]> {
    const summaries = await mapConcurrently(ids, 10, (id) => this.gmail.getSummary(id));
    return summaries.filter((summary) => summary !== null);
  }

  private async fetchPage(labelIds: string[], search = '', pageToken?: string) {
    const { ids, nextPageToken } = await this.gmail.listIds({ labelIds, search }, pageToken);
    return { messages: await this.fetchSummaries(ids), nextPageToken };
  }

  /** Loads the first page of a mailbox, unless that happened already. */
  openMailbox(labelIds: string[]): Promise<void> {
    return this.exclusively(async () => {
      if (!(await this.store.getMailboxPosition(labelIds))) await this.loadPage(labelIds);
    });
  }

  loadOlder(labelIds: string[]): Promise<void> {
    return this.exclusively(() => this.loadPage(labelIds));
  }

  private async loadPage(labelIds: string[]) {
    const position = await this.store.getMailboxPosition(labelIds);
    if (position?.isComplete) return;

    // Asking by date survives restarts and new arrivals, which would shift a page token. The
    // extra second includes messages that share the oldest one's second.
    const search = position ? `before:${Math.floor(position.loadedBackTo / 1000) + 1}` : '';
    const messages: MessageSummary[] = [];
    let pageToken: string | undefined;
    do {
      const page = await this.fetchPage(labelIds, search, pageToken);
      messages.push(...page.messages);
      pageToken = page.nextPageToken;
      // Usually one round. More only if a whole page falls within that shared second.
    } while (pageToken && position && !messages.some((message) => message.date < position.loadedBackTo));

    this.assertRunning();
    await this.store.savePage({ labelIds, messages, isLastPage: !pageToken });
  }

  /** Searches all of Gmail and saves the results, so they can be opened like any other message. */
  search(text: string, pageToken?: string): Promise<{ ids: string[]; nextPageToken?: string }> {
    return this.exclusively(async () => {
      const { messages, nextPageToken } = await this.fetchPage([], text, pageToken);
      this.assertRunning();
      await this.store.saveMessages(messages);
      return { ids: messages.map((message) => message.id), nextPageToken };
    });
  }

  /**
   * Bodies never change once received, so unlike labels they can be fetched at any time.
   * Resolves false if the message no longer exists.
   */
  async loadBody(id: string): Promise<boolean> {
    const message = await this.gmail.getMessage(id);
    this.assertRunning();
    if (!message) {
      await this.store.deleteMessage(id);
      return false;
    }
    if (!(await this.store.getMessage(id))) await this.store.saveMessages([message.summary]);
    await this.store.saveBody(id, message.body);
    return true;
  }

  /** Attachments and embedded pictures are not kept on the device. */
  async loadFiles(messageId: string, partIds: string[]): Promise<Map<string, string>> {
    const files = await this.gmail.getFiles(messageId, partIds);
    this.assertRunning(); // a file must not open after signing out
    return files;
  }

  private async downloadBodies() {
    if (this.isDownloadingBodies) return;
    this.isDownloadingBodies = true;
    try {
      await mapConcurrently(await this.store.getInboxIdsWithoutBody(OFFLINE_BODIES), 3, (id) => this.loadBody(id));
    } finally {
      this.isDownloadingBodies = false;
    }
  }
}
