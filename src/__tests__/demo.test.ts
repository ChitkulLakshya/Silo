import initSqlJs from 'sql.js';
import { DemoGmail } from '../demo/demoGmail';
import { sampleMailbox } from '../demo/sampleMail';
import { buildRawMessage } from '../gmail/compose';
import { fromSqlJs } from '../mail/sqlJs';
import { MailStore } from '../mail/store';
import { SyncEngine } from '../mail/sync';

it('runs the real store and sync engine: offline, then delivered', async () => {
  const demo = new DemoGmail();
  const store = await MailStore.open(fromSqlJs(new (await initSqlJs()).Database()));
  const sync = new SyncEngine(demo.client, store, jest.fn());
  await sync.sync();
  const [newest] = (await store.getMailbox(['INBOX'], 5)).messages;

  demo.setIsOffline(true);
  await store.changeLabels(newest.id, { remove: ['INBOX'] }, null);
  await sync.sync();
  expect(sync.getStatus().problem).toBe('offline');
  expect(demo.messages.get(newest.id)?.labelIds).toContain('INBOX');

  demo.setIsOffline(false);
  await sync.sync();
  expect(demo.messages.get(newest.id)?.labelIds).not.toContain('INBOX');
  sync.stop();
});

it('files sent mail under Sent, with its text intact', async () => {
  const demo = new DemoGmail();
  const subject = 'नमस्ते '.repeat(12).trim();
  const raw = buildRawMessage({ to: '"Rao, अनन्या" <a@x.example>', subject, body: '₹500 है' });
  await demo.client.sendDraft(await demo.client.createDraft(raw), raw);
  const { ids } = await demo.client.listIds({ labelIds: ['SENT'], search: '' });
  expect((await demo.client.getMessage(ids[0]))?.summary).toMatchObject({
    subject,
    snippet: '₹500 है',
    to: [{ name: 'Rao, अनन्या', email: 'a@x.example' }],
  });
});

it('uses only addresses that can never belong to anyone', () => {
  for (const { summary } of sampleMailbox(0)) {
    for (const { email } of [summary.from, ...summary.to]) expect(email).toMatch(/\.example$/);
  }
});
