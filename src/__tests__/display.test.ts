import { buildEmailDocument, embedImages, findContentIds, hasRemoteImages } from '../gmail/emailHtml';
import { applyLabelChange, belongsInList } from '../gmail/labels';
import { MessageSummary } from '../gmail/types';
import { formatListTime, groupByDay } from '../utils/dates';

describe('buildEmailDocument', () => {
  const build = (html: string, allowRemoteImages = false) =>
    buildEmailDocument({ html, text: null }, { allowRemoteImages });

  it('blocks remote images until allowed', () => {
    expect(build('')).toContain('img-src data:;');
    expect(build('', true)).toContain('img-src data: https: http:;');
  });

  it('puts the policy before the message', () => {
    const document = build('<p>Body</p>');
    expect(document.indexOf('Content-Security-Policy')).toBeLessThan(document.indexOf('<p>Body</p>'));
  });

  it('disarms meta refresh and base, even when nested', () => {
    const body = build('<META http-equiv=refresh content="0;url=//x"><me<meta>ta><base href=//x>').split('<body>')[1];
    expect(body).not.toMatch(/<(meta|base)\b/i);
  });

  it('escapes plain text', () => {
    expect(buildEmailDocument({ html: null, text: '<b>&' }, { allowRemoteImages: false })).toContain('&lt;b&gt;&amp;');
  });
});

it.each([
  ['<img src="https://x/p.gif">', true],
  ['<td background=http://x/p.gif>', true],
  ['<div style="background:url(\'//x/p.gif\')">', true],
  ['<img src="data:image/png;base64,AA"><a href="https://x">link</a>', false],
])('detects remote images in %s', (html, expected) => expect(hasRemoteImages(html)).toBe(expected));

describe('labels', () => {
  const message = { labelIds: ['INBOX', 'UNREAD'] } as MessageSummary;

  it('adds without duplicates and removes', () => {
    expect(applyLabelChange(message, { add: ['INBOX', 'STARRED'], remove: ['UNREAD'] }).labelIds).toEqual([
      'INBOX',
      'STARRED',
    ]);
  });

  it('drops archived mail from the inbox only, and trashed mail everywhere', () => {
    const archived = applyLabelChange(message, { remove: ['INBOX'] });
    expect(belongsInList(archived, ['INBOX'])).toBe(false);
    expect(belongsInList(archived, [])).toBe(true);
    expect(belongsInList(applyLabelChange(message, { add: ['TRASH'] }), [])).toBe(false);
  });
});

describe('dates', () => {
  const now = new Date(2026, 5, 15, 10, 0);
  const at = (...args: [number, number, number, number?]) => ({ date: new Date(...args).getTime() });

  it('groups by calendar day, not by elapsed hours', () => {
    const items = [at(2026, 5, 15, 1), at(2026, 5, 14, 23), at(2026, 5, 10), at(2025, 0, 1)];
    expect(groupByDay(items, now).map((section) => section.title)).toEqual([
      'Today',
      'Yesterday',
      'Last 7 days',
      'Older',
    ]);
  });

  it('shows the year only for other years', () => {
    expect(formatListTime(at(2026, 0, 2).date, now)).not.toContain('2026');
    expect(formatListTime(at(2025, 0, 2).date, now)).toContain('2025');
  });
});

describe('embedImages', () => {
  const embed = (mimeType: string) =>
    embedImages('<img src="cid:a"><img src="cid:b">', [{ partId: '1', mimeType, contentId: 'a' }], new Map([['1', 'a-_b']]));

  it('fills in the pictures it has', () => {
    expect(embed('image/png')).toBe('<img src="data:image/png;base64,a+/b"><img src="cid:b">');
  });

  it('understands unquoted addresses and styles, and leaves plain text alone', () => {
    const html =
      '<img src=cid:a><td background="cid:b"><p style="background:url(cid:c)">"cid:d"</p>' +
      '<style><!-- p { background: url(cid:e) } --></style><img alt="1 > 0" src="cid:f">';
    expect([...findContentIds(html)]).toEqual(['a', 'b', 'c', 'e', 'f']);

    const text = '<p>"src=cid:a" url(cid:a)</p>';
    expect([...findContentIds(text)]).toEqual([]);
    const image = { partId: '1', contentId: 'a', mimeType: 'image/png' };
    expect(embedImages(text, [image], new Map([['1', 'AAAA']]))).toBe(text);
  });

  it('refuses a type that would break out of the attribute', () => {
    expect(embed('image/png" onerror="x')).toContain('src="cid:a"');
  });
});
