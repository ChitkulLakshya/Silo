import { parseAddress, parseAddressList } from './address';
import { findContentIds } from './emailHtml';
import { decodeBase64Url, decodeEntities } from './text';
import { Attachment, GmailMessage, GmailPart, MessageBody, MessageSummary } from './types';

function getHeader(message: GmailMessage, name: string): string {
  const header = message.payload?.headers?.find((h) => h.name.toLowerCase() === name);
  return header?.value ?? '';
}

export function parseSummary(message: GmailMessage): MessageSummary {
  return {
    id: message.id,
    threadId: message.threadId,
    labelIds: message.labelIds ?? [],
    from: parseAddress(getHeader(message, 'from')),
    to: parseAddressList(getHeader(message, 'to')),
    subject: getHeader(message, 'subject'),
    // Gmail returns snippets HTML-escaped.
    snippet: decodeEntities(message.snippet ?? ''),
    date: Number(message.internalDate ?? 0),
  };
}

type MessageContent = Pick<MessageBody, 'html' | 'text' | 'attachments' | 'inlineImages'>;

/**
 * Walks the MIME tree. Mail with attachments nests its body
 * (mixed > related > alternative > html), so the top level alone is not enough.
 */
export function extractBody(root: GmailPart | undefined): MessageContent {
  const html: string[] = [];
  const text: string[] = [];
  const files: (Attachment & { contentId: string })[] = [];

  const visit = (part: GmailPart) => {
    const mimeType = part.mimeType ?? 'application/octet-stream';
    const contentId = part.headers?.find((h) => h.name.toLowerCase() === 'content-id')?.value ?? '';
    if (part.filename || (contentId && mimeType.startsWith('image/'))) {
      files.push({
        partId: part.partId ?? '',
        filename: part.filename || 'image',
        mimeType,
        size: part.body?.size ?? 0,
        contentId: contentId.replace(/^<|>$/g, ''),
      });
      return;
    }
    if (part.body?.data) {
      if (mimeType === 'text/html') html.push(decodeBase64Url(part.body.data));
      else if (mimeType === 'text/plain') text.push(decodeBase64Url(part.body.data));
    }
    part.parts?.forEach(visit);
  };
  if (root) visit(root);

  // A picture that the text never shows would be lost if it were not listed as a file.
  const shown = findContentIds(html.join());
  const isInline = (file: { mimeType: string; contentId: string }) =>
    file.mimeType.startsWith('image/') && shown.has(file.contentId);
  return {
    html: html.join('<br>') || null,
    text: text.join('\n') || null,
    attachments: files
      .filter((file) => !isInline(file))
      .map(({ partId, filename, mimeType, size }) => ({ partId, filename, mimeType, size })),
    inlineImages: files
      .filter(isInline)
      .map(({ partId, mimeType, contentId }) => ({ partId, mimeType, contentId })),
  };
}

export function findPart(part: GmailPart | undefined, partId: string): GmailPart | undefined {
  if (!part || part.partId === partId) return part;
  for (const child of part.parts ?? []) {
    const found = findPart(child, partId);
    if (found) return found;
  }
  return undefined;
}

export function parseBody(message: GmailMessage): MessageBody {
  return {
    ...extractBody(message.payload),
    replyTo: parseAddressList(getHeader(message, 'reply-to')),
    messageId: getHeader(message, 'message-id'),
    references: getHeader(message, 'references'),
  };
}
