import { parseAddress, parseAddressList } from '../gmail/address';
import { extractBody, parseSummary } from '../gmail/parse';
import { htmlToText } from '../gmail/text';
import { GmailPart } from '../gmail/types';

const data = (text: string) => Buffer.from(text).toString('base64url');
const part = (mimeType: string, text: string): GmailPart => ({ mimeType, body: { data: data(text) } });

describe('extractBody', () => {
  it('reads a body that is not multipart', () => {
    expect(extractBody(part('text/html', '<p>Hi</p>')).html).toBe('<p>Hi</p>');
  });

  it('finds the body nested beneath attachments', () => {
    const body = extractBody({
      mimeType: 'multipart/mixed',
      parts: [
        {
          mimeType: 'multipart/related',
          parts: [
            { mimeType: 'multipart/alternative', parts: [part('text/plain', 'Hi'), part('text/html', '<p>Hi</p>')] },
          ],
        },
        { mimeType: 'application/pdf', filename: 'invoice.pdf', body: { attachmentId: 'x', size: 10 } },
      ],
    });
    expect(body).toEqual({
      html: '<p>Hi</p>',
      text: 'Hi',
      inlineImages: [],
      attachments: [{ partId: '', filename: 'invoice.pdf', mimeType: 'application/pdf', size: 10 }],
    });
  });

  it('decodes text as UTF-8', () => {
    expect(extractBody(part('text/plain', 'Café — ₹500 नमस्ते 🎉')).text).toBe('Café — ₹500 नमस्ते 🎉');
  });

  it('treats an attached text file as an attachment, not the body', () => {
    const body = extractBody({ ...part('text/plain', 'log'), filename: 'log.txt' });
    expect(body.text).toBeNull();
    expect(body.attachments).toHaveLength(1);
  });
});

it('parses a summary, unescaping the snippet', () => {
  const summary = parseSummary({
    id: '1',
    threadId: 't',
    labelIds: ['INBOX', 'UNREAD'],
    snippet: 'It&#39;s &lt;here&gt; &amp; now',
    internalDate: '1700000000000',
    payload: { headers: [{ name: 'FROM', value: 'Ann <ann@x.test>' }] },
  });
  expect(summary).toMatchObject({
    from: { name: 'Ann', email: 'ann@x.test' },
    snippet: "It's <here> & now",
    date: 1700000000000,
    subject: '',
  });
});

describe('addresses', () => {
  it.each([
    ['a@x.test', { name: '', email: 'a@x.test' }],
    ['"Doe, \\"JD\\" Jane" <j@x.test>', { name: 'Doe, "JD" Jane', email: 'j@x.test' }],
  ])('parses %s', (input, expected) => expect(parseAddress(input)).toEqual(expected));

  it('does not split on a comma inside a quoted name', () => {
    expect(parseAddressList('"Doe, Jane" <j@x.test>, bob@x.test,').map((a) => a.email)).toEqual([
      'j@x.test',
      'bob@x.test',
    ]);
  });
});

it('turns HTML into readable text without styles or scripts', () => {
  const html = '<style>p{}</style><p>One&nbsp;two</p>\n<p>Three<br>four</p><script>x()</script>';
  expect(htmlToText(html)).toBe('One two\nThree\nfour');
});

it('keeps pictures shown in the text apart from attached ones', () => {
  const image = (partId: string, contentId: string) => ({
    partId,
    mimeType: 'image/png',
    filename: `${partId}.png`,
    headers: [{ name: 'Content-ID', value: `<${contentId}>` }],
  });
  const body = extractBody({ parts: [part('text/html', '<img src="cid:logo%40x">'), image('1', 'logo@x'), image('2', 'unused')] });
  expect(body.inlineImages).toEqual([{ partId: '1', mimeType: 'image/png', contentId: 'logo@x' }]);
  expect(body.attachments.map((file) => file.partId)).toEqual(['2']);
});
