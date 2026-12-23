import { buildRawMessage, createForward, createReply, encodeHeaderText } from '../gmail/compose';
import { MessageDetail } from '../gmail/types';

const message: MessageDetail = {
  id: '1',
  threadId: 'thread',
  labelIds: [],
  from: { name: 'Ann', email: 'ann@x.test' },
  to: [{ name: '', email: 'me@x.test' }],
  subject: 'Plan',
  snippet: '',
  date: 0,
  replyTo: [],
  messageId: '<2@x>',
  references: '<1@x>',
  html: null,
  text: 'Line 1\r\nLine 2',
  attachments: [],
  inlineImages: [],
};

const decode = (raw: string) => {
  const [head, body] = Buffer.from(raw, 'base64url').toString().split('\r\n\r\n');
  return { head, body: Buffer.from(body, 'base64').toString() };
};

describe('createReply', () => {
  it('quotes the original and carries the threading headers', () => {
    const reply = createReply(message, 'me@x.test');
    expect(reply).toMatchObject({
      to: 'Ann <ann@x.test>',
      subject: 'Re: Plan',
      threadId: 'thread',
      inReplyTo: '<2@x>',
      references: '<1@x> <2@x>',
    });
    expect(reply.body).toContain('> Line 1\n> Line 2');
  });

  it('does not stack Re: prefixes', () => {
    expect(createReply({ ...message, subject: 'RE: Plan' }, '').subject).toBe('RE: Plan');
  });

  it('honours Reply-To', () => {
    const replyTo = [{ name: '', email: 'list@x.test' }];
    expect(createReply({ ...message, replyTo }, '').to).toBe('list@x.test');
  });

  it('answers the recipient when following up on our own message', () => {
    expect(createReply(message, 'ANN@x.test').to).toBe('me@x.test');
  });
});

it('forwards as a new conversation', () => {
  const forward = createForward(message);
  expect(forward).toMatchObject({ to: '', subject: 'Fwd: Plan' });
  expect(forward.threadId).toBeUndefined();
});

describe('buildRawMessage', () => {
  it('round-trips non-English text', () => {
    const { head, body } = decode(buildRawMessage({ to: 'a@x.test', subject: 'नमस्ते', body: '₹500 🎉' }));
    expect(head).toContain('Subject: =?UTF-8?B?');
    expect(body).toBe('₹500 🎉');
  });

  it('cannot be tricked into adding headers', () => {
    const { head } = decode(
      buildRawMessage({ to: 'a@x.test\r\nBcc: evil@x.test', subject: 'Hi\r\nBcc: evil@x.test', body: '' }),
    );
    expect(head).not.toMatch(/^Bcc:/m);
  });
});

it('keeps every encoded word within 75 characters and lossless', () => {
  const subject = 'नमस्ते दुनिया 🎉 '.repeat(6).trim();
  const words = encodeHeaderText(subject).split('\r\n ');
  expect(words.every((word) => word.length <= 75)).toBe(true);
  expect(words.map((word) => Buffer.from(word.slice(10, -2), 'base64').toString()).join('')).toBe(subject);
});
