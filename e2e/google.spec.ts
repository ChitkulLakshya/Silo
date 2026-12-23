import { expect, Route, test } from '@playwright/test';
import { button, email, text } from './helpers';

// The rest runs in the demo. This covers what the demo leaves out: Google sign-in and Gmail's real API format.
test('signs in with Google, archives through Gmail, and asks again when the session ends', async ({ page, context }) => {
  const encode = (value: string) => Buffer.from(value).toString('base64url');
  const message = {
    id: 'm1',
    threadId: 'm1',
    labelIds: ['INBOX', 'UNREAD'],
    snippet: 'It&#39;s here',
    internalDate: String(Date.now()),
    payload: {
      mimeType: 'text/html',
      headers: [
        { name: 'From', value: '"Rao, Ann" <ann@x.test>' },
        { name: 'To', value: 'me@work.test' },
        { name: 'Subject', value: 'नमस्ते' },
      ],
      body: { data: encode('<p>Café — ₹500</p>') },
    },
  };
  const changes: string[] = [];
  let hasExpired = false;

  await context.route('https://accounts.google.com/**', (route) => {
    const query = new URL(route.request().url()).searchParams;
    const answer = new URLSearchParams({
      access_token: 'fake',
      token_type: 'Bearer',
      expires_in: '3600',
      scope: query.get('scope')!,
      state: query.get('state')!,
    });
    return route.fulfill({ status: 302, headers: { location: `${query.get('redirect_uri')}#${answer}` } });
  });
  await context.route('https://gmail.googleapis.com/**', (route: Route) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (hasExpired) return route.fulfill({ status: 401, headers, json: {} });
    const path = new URL(request.url()).pathname.split('/users/me/')[1];
    if (request.method() === 'POST') {
      const { removeLabelIds } = request.postDataJSON();
      changes.push(...removeLabelIds);
      message.labelIds = message.labelIds.filter((label) => !removeLabelIds.includes(label));
    }
    const replies: Record<string, object> = {
      profile: { emailAddress: 'me@work.test', historyId: '1' },
      'labels/INBOX': { messagesUnread: 1 },
      messages: { messages: [{ id: 'm1' }] },
      history: { historyId: '1' },
    };
    return route.fulfill({ headers, json: replies[path] ?? message });
  });

  await page.goto('');
  await button(page, 'Connect Work Email').click();
  await expect(text(page, '1 unread email')).toBeVisible();
  await expect(text(page, "It's here")).toBeVisible();
  await button(page, /Rao, Ann/).click();
  await expect(email(page).getByText('Café — ₹500')).toBeVisible();
  await button(page, 'Archive').click();
  await expect.poll(() => changes).toEqual(['UNREAD', 'INBOX']);

  hasExpired = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(text(page, 'Your session ended. Please sign in again.')).toBeVisible();
});
