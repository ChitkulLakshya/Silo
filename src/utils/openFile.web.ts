import { base64UrlToBytes } from '../gmail/text';
import { OpenableFile } from './openFile.types';

export function clearOpenedFiles() {}

/** Always downloads. Showing a sender's file in a tab would run it with this site's privileges. */
export async function openFile({ filename, data }: OpenableFile) {
  const url = URL.createObjectURL(new Blob([base64UrlToBytes(data)], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
