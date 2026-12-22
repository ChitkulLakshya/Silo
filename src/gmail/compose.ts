import { formatAddress, parseAddressList } from './address';
import { encodeBase64Utf8, htmlToText } from './text';
import { Address, MessageDetail } from './types';

export interface Draft {
  to: string;
  subject: string;
  body: string;
  /** Set on replies so Gmail keeps the conversation together. */
  threadId?: string;
  inReplyTo?: string;
  references?: string;
}

const EMPTY_DRAFT: Draft = { to: '', subject: '', body: '' };

export type ComposeMode = 'new' | 'reply' | 'forward';

const plainBody = (message: MessageDetail) =>
  (message.text ?? htmlToText(message.html ?? '')).replace(/\r\n/g, '\n').trimEnd();

const withPrefix = (prefix: string, subject: string) =>
  subject.toLowerCase().startsWith(prefix.toLowerCase()) ? subject : `${prefix} ${subject}`.trim();

const formatList = (addresses: Address[]) => addresses.map(formatAddress).join(', ');

export function createReply(message: MessageDetail, ownEmail: string): Draft {
  const isOwn = message.from.email.toLowerCase() === ownEmail.toLowerCase();
  const recipients = isOwn ? message.to : message.replyTo.length ? message.replyTo : [message.from];
  const quoted = plainBody(message)
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');
  const when = new Date(message.date).toLocaleString();

  return {
    to: formatList(recipients),
    subject: withPrefix('Re:', message.subject),
    body: `\n\nOn ${when}, ${formatAddress(message.from)} wrote:\n${quoted}`,
    threadId: message.threadId,
    inReplyTo: message.messageId,
    references: `${message.references} ${message.messageId}`.trim(),
  };
}

export function createForward(message: MessageDetail): Draft {
  return {
    to: '',
    subject: withPrefix('Fwd:', message.subject),
    body: [
      '',
      '',
      '---------- Forwarded message ----------',
      `From: ${formatAddress(message.from)}`,
      `Date: ${new Date(message.date).toLocaleString()}`,
      `Subject: ${message.subject}`,
      `To: ${formatList(message.to)}`,
      '',
      plainBody(message),
    ].join('\n'),
  };
}

export function createDraft(mode: ComposeMode, message: MessageDetail | undefined, ownEmail: string): Draft {
  if (!message || mode === 'new') return EMPTY_DRAFT;
  return mode === 'reply' ? createReply(message, ownEmail) : createForward(message);
}

/** Line breaks in a header value would let it inject further headers. */
const singleLine = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();

/** RFC 2047: non-ASCII header text becomes encoded words of at most 75 characters. */
export function encodeHeaderText(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  const words: string[] = [];
  let chunk = '';
  for (const char of value) {
    if (new TextEncoder().encode(chunk + char).length > 45) {
      words.push(chunk);
      chunk = '';
    }
    chunk += char;
  }
  return [...words, chunk].map((word) => `=?UTF-8?B?${encodeBase64Utf8(word)}?=`).join('\r\n ');
}

function encodeRecipient(address: Address): string {
  const isAscii = /^[\x20-\x7e]*$/.test(address.name);
  return isAscii ? formatAddress(address) : `${encodeHeaderText(address.name)} <${address.email}>`;
}

/** Builds the base64url RFC 2822 message that Gmail's send endpoint expects. */
export function buildRawMessage(draft: Draft): string {
  const recipients = parseAddressList(singleLine(draft.to));
  const body = encodeBase64Utf8(draft.body.replace(/\r?\n/g, '\r\n'));
  const message = [
    `To: ${recipients.map(encodeRecipient).join(',\r\n ')}`,
    `Subject: ${encodeHeaderText(singleLine(draft.subject))}`,
    ...(draft.inReplyTo ? [`In-Reply-To: ${singleLine(draft.inReplyTo)}`] : []),
    ...(draft.references ? [`References: ${singleLine(draft.references)}`] : []),
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    body.replace(/.{76}/g, '$&\r\n'),
  ].join('\r\n');
  return encodeBase64Utf8(message).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
