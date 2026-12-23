import { Address } from './types';

/** Splits on commas that are not inside a quoted name or an <address>. */
function splitAddresses(value: string): string[] {
  const parts: string[] = [];
  let current = '';
  let inQuotes = false;
  let inAngle = false;
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === '\\' && inQuotes) {
      current += char + (value[++i] ?? '');
      continue;
    }
    if (char === '"') inQuotes = !inQuotes;
    else if (!inQuotes && char === '<') inAngle = true;
    else if (!inQuotes && char === '>') inAngle = false;
    if (char === ',' && !inQuotes && !inAngle) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  return [...parts, current].map((part) => part.trim()).filter(Boolean);
}

export function parseAddress(value: string): Address {
  const match = value.match(/^(.*)<([^<>]*)>\s*$/s);
  if (!match) return { name: '', email: value.trim() };
  const name = match[1].trim().replace(/^"([\s\S]*)"$/, '$1').replace(/\\(.)/g, '$1');
  return { name, email: match[2].trim() };
}

export const parseAddressList = (value: string): Address[] => splitAddresses(value).map(parseAddress);

export const isValidEmail = (email: string): boolean => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email);

export const displayName = (address: Address): string => address.name || address.email || 'Unknown sender';

/** For editable fields; quotes the name when it contains characters with a meaning in address lists. */
export function formatAddress({ name, email }: Address): string {
  if (!name) return email;
  const safeName = /[",<>@;:()\\[\]]/.test(name) ? `"${name.replace(/(["\\])/g, '\\$1')}"` : name;
  return `${safeName} <${email}>`;
}
