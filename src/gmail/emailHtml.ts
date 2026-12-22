import { escapeHtml } from './text';
import { MessageDetail } from './types';

const REMOTE_CONTENT = /(?:src|srcset|background)\s*=\s*["']?\s*(?:https?:)?\/\/|url\(\s*["']?\s*(?:https?:)?\/\//i;

export const hasRemoteImages = (html: string | null): boolean => html !== null && REMOTE_CONTENT.test(html);

/**
 * Wraps an untrusted email body for display.
 *
 * The views that show it turn scripting off; this policy is the second layer. It blocks
 * scripts, frames, forms and every network request, so opening a message cannot tell the
 * sender it was read. Images load only once the user asks for them.
 */
export function buildEmailDocument(
  message: Pick<MessageDetail, 'html' | 'text'>,
  { allowRemoteImages, linkTarget }: { allowRemoteImages: boolean; linkTarget?: '_blank' },
): string {
  const policy = [
    "default-src 'none'",
    "style-src 'unsafe-inline'",
    `img-src data:${allowRemoteImages ? ' https: http:' : ''}`,
    "form-action 'none'",
    linkTarget ? '' : "base-uri 'none'",
  ]
    .filter(Boolean)
    .join('; ');

  // CSP cannot stop <meta refresh> from navigating or <base> from redirecting links, so
  // rename those tags. Only the tag opener is rewritten, so nested tricks cannot rebuild one.
  const body = message.html
    ? message.html.replace(/<(meta|base)\b/gi, '<x-$1')
    : `<div style="white-space: pre-wrap">${escapeHtml(message.text ?? 'This message has no text.')}</div>`;

  return `<!DOCTYPE html>
<html>
<head>
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
${linkTarget ? `<base target="${linkTarget}">` : ''}
<style>
body { font-family: -apple-system, Roboto, sans-serif; padding: 16px; margin: 0; color: #374151; font-size: 15px; line-height: 1.6; overflow-wrap: anywhere; }
img { max-width: 100%; height: auto; }
a { color: #0B69FF; }
</style>
</head>
<body>${body}</body>
</html>`;
}
