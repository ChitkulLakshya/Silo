import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { base64UrlToBytes } from '../gmail/text';
import { OpenableFile } from './openFile.types';

const folder = () => new Directory(Paths.cache, 'attachments');

/** The app a file was opened in may still be reading it, so files go when the next one is opened or on sign-out. */
export function clearOpenedFiles() {
  if (folder().exists) folder().delete();
}

/** Hands a file to the system's share sheet, to view or save it with another app. */
export async function openFile({ filename, mimeType, data }: OpenableFile) {
  clearOpenedFiles();
  folder().create({ intermediates: true });
  // The sender chose this name; it must not be able to point outside the folder.
  const safeName = filename.replace(/[/\\:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_').slice(-120);
  const file = new File(folder(), safeName || 'attachment');
  file.write(base64UrlToBytes(data));
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: filename });
}
