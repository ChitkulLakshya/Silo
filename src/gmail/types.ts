export interface Address {
  name: string;
  email: string;
}

export interface MessageSummary {
  id: string;
  threadId: string;
  labelIds: string[];
  from: Address;
  to: Address[];
  subject: string;
  snippet: string;
  /** Epoch milliseconds at which Gmail received the message. */
  date: number;
}

export interface Attachment {
  /** Where the file sits in the message. Unlike Gmail's attachment IDs, this never changes. */
  partId: string;
  filename: string;
  mimeType: string;
  size: number;
}

/** A picture placed in the text by its Content-ID. */
export interface InlineImage {
  partId: string;
  mimeType: string;
  contentId: string;
}

/** What a message contains beyond its summary. Never changes once received. */
export interface MessageBody {
  replyTo: Address[];
  /** RFC 2822 Message-ID, needed to thread a reply. */
  messageId: string;
  references: string;
  html: string | null;
  text: string | null;
  attachments: Attachment[];
  inlineImages: InlineImage[];
}

export type MessageDetail = MessageSummary & MessageBody;

// The parts of Gmail's REST responses that Silo reads.
export interface GmailHeader {
  name: string;
  value: string;
}

export interface GmailPart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: { data?: string; size?: number; attachmentId?: string };
  parts?: GmailPart[];
}

export interface GmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailPart;
}
