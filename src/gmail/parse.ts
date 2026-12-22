import { parseAddress, parseAddressList } from './address';
import { decodeBase64Url, decodeEntities } from './text';
import { Attachment, GmailMessage, GmailPart, MessageDetail, MessageSummary } from './types';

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

/**
 * Walks the MIME tree. Mail with attachments nests its body
 * (mixed > related > alternative > html), so the top level alone is not enough.
 */
export function extractBody(root: GmailPart | undefined): Pick<MessageDetail, 'html' | 'text' | 'attachments'> {
  const html: string[] = [];
  const text: string[] = [];
  const attachments: Attachment[] = [];

  const visit = (part: GmailPart) => {
    if (part.filename) {
      attachments.push({
        filename: part.filename,
        mimeType: part.mimeType ?? 'application/octet-stream',
        size: part.body?.size ?? 0,
      });
      return;
    }
    if (part.body?.data) {
      if (part.mimeType === 'text/html') html.push(decodeBase64Url(part.body.data));
      else if (part.mimeType === 'text/plain') text.push(decodeBase64Url(part.body.data));
    }
    part.parts?.forEach(visit);
  };
  if (root) visit(root);

  return { html: html.join('<br>') || null, text: text.join('\n') || null, attachments };
}

export function parseDetail(message: GmailMessage): MessageDetail {
  return {
    ...parseSummary(message),
    ...extractBody(message.payload),
    replyTo: parseAddressList(getHeader(message, 'reply-to')),
    messageId: getHeader(message, 'message-id'),
    references: getHeader(message, 'references'),
  };
}
