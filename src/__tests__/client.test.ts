import { createTokenCache } from '../auth/tokenCache';
import { createGmailClient, GmailError, isRetryable, NetworkError, SessionExpiredError } from '../gmail/client';

const respond = (status: number, body: object = {}) =>
  ({ ok: status < 400, status, text: async () => JSON.stringify(body) }) as Response;

const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();
const tokenOf = (call: number) => (fetchMock.mock.calls[call][1].headers as Record<string, string>).Authorization;

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

function setup(tokens: string[]) {
  const cache = createTokenCache(async () => {
    const token = tokens.shift();
    if (!token) throw new SessionExpiredError();
    return token;
  });
  const onExpired = jest.fn();
  const source = {
    getAccessToken: cache.get,
    invalidateToken: async (token: string) => void cache.invalidate(token),
  };
  return { client: createGmailClient(source, onExpired), onExpired };
}

describe('session handling', () => {
  it('refreshes a rejected token and repeats the request', async () => {
    fetchMock.mockResolvedValueOnce(respond(401)).mockResolvedValueOnce(respond(200, { emailAddress: 'me@x.test' }));
    const { client, onExpired } = setup(['old', 'new']);
    await expect(client.getProfile()).resolves.toEqual({ emailAddress: 'me@x.test' });
    expect([tokenOf(0), tokenOf(1)]).toEqual(['Bearer old', 'Bearer new']);
    expect(onExpired).not.toHaveBeenCalled();
  });

  it('ends the session when the new token is rejected too', async () => {
    fetchMock.mockResolvedValue(respond(401));
    const { client, onExpired } = setup(['old', 'new']);
    await expect(client.getProfile()).rejects.toThrow(SessionExpiredError);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onExpired).toHaveBeenCalled();
  });

  it('refreshes once when many requests fail together', async () => {
    fetchMock.mockImplementation(async (_url, init) =>
      respond((init.headers as Record<string, string>).Authorization === 'Bearer old' ? 401 : 200),
    );
    const spare = ['old', 'new', 'unused'];
    const { client } = setup(spare);
    await Promise.all(Array.from({ length: 20 }, () => client.getProfile()));
    expect(spare).toEqual(['unused']);
  });
});

it('ignores a token that arrives after signing out', async () => {
  let release = (_: string) => {};
  const fetchToken = jest.fn(() => new Promise<string>((resolve) => (release = resolve)));
  const cache = createTokenCache(fetchToken);
  const early = cache.get();
  cache.clear();
  release('previous account');
  await early;
  cache.get();
  expect(fetchToken).toHaveBeenCalledTimes(2);
});

it('reports a deleted message as missing rather than as an error', async () => {
  fetchMock.mockResolvedValue(respond(404));
  await expect(setup(['t']).client.getSummary('gone')).resolves.toBeNull();
});

it('encodes a search', async () => {
  fetchMock.mockResolvedValue(respond(200, {}));
  await setup(['t']).client.listIds({ labelIds: ['INBOX'], search: 'from:ann & bob' });
  expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('q')).toBe('from:ann & bob');
});

it('tells losing the connection apart from a refusal', async () => {
  fetchMock.mockRejectedValue(new TypeError('Network request failed'));
  await expect(setup(['t']).client.getProfile()).rejects.toThrow(NetworkError);
});

it.each([
  [new GmailError(429, '', ''), true],
  [new GmailError(403, 'userRateLimitExceeded', ''), true],
  [new GmailError(503, '', ''), true],
  [new NetworkError(), true],
  [new TypeError('a bug, not a network problem'), false],
  [new GmailError(403, 'insufficientPermissions', ''), false],
  [new GmailError(404, '', ''), false],
  [new SessionExpiredError(), false],
])('decides whether to retry %s', (error, expected) => expect(isRetryable(error)).toBe(expected));

it('gives up on a reply that stalls halfway', async () => {
  jest.useFakeTimers();
  fetchMock.mockImplementation(
    async (_url, { signal }) =>
      ({
        ok: true,
        status: 200,
        text: () => new Promise((_, reject) => signal!.addEventListener('abort', () => reject(new Error('aborted')))),
      }) as Response,
  );
  const result = expect(setup(['t']).client.getProfile()).rejects.toThrow(NetworkError);
  await jest.advanceTimersByTimeAsync(31_000);
  await result;
  jest.useRealTimers();
});

it('finds files again by their place in the message, because attachment IDs expire', async () => {
  const payload = { parts: [{ partId: '0' }, { partId: '1', parts: [{ partId: '1.2', body: { attachmentId: 'fresh' } }] }] };
  fetchMock.mockResolvedValueOnce(respond(200, { payload })).mockResolvedValueOnce(respond(200, { data: 'SGk' }));
  const files = await setup(['t']).client.getFiles('m', ['1.2', '9']);
  expect(fetchMock.mock.calls[1][0]).toMatch(/messages\/m\/attachments\/fresh$/);
  expect([...files]).toEqual([['1.2', 'SGk']]);
});

it('takes a message out of the trash and back to the inbox', async () => {
  fetchMock.mockImplementation(async () => respond(200));
  await setup(['t']).client.changeLabels('m', { add: ['INBOX'], remove: ['TRASH'] });
  expect(fetchMock.mock.calls.map(([url]) => url.split('/').pop())).toEqual(['untrash', 'modify']);
  expect(JSON.parse(fetchMock.mock.calls[1][1].body as string)).toEqual({ addLabelIds: ['INBOX'], removeLabelIds: [] });
});

it('renews a rejected token without waiting for the rest of the reply', async () => {
  const stalled = { ok: false, status: 401, text: () => new Promise(() => {}) } as unknown as Response;
  fetchMock.mockResolvedValueOnce(stalled).mockResolvedValueOnce(respond(200, { emailAddress: 'me@x.test' }));
  await expect(setup(['old', 'new']).client.getProfile()).resolves.toEqual({ emailAddress: 'me@x.test' });
});
