import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useMailSession } from '../auth/AuthContext';
import { Attachment } from '../gmail/types';
import { SessionStoppedError } from '../mail/sync';
import { useColors } from '../theme/useColors';
import { formatFileSize } from '../utils/fileSize';
import { notify } from '../utils/notify';
import { openFile } from '../utils/openFile';

export function AttachmentList({ messageId, attachments }: { messageId: string; attachments: Attachment[] }) {
  const { sync } = useMailSession();
  const colors = useColors();
  const [openingId, setOpeningId] = useState<string | null>(null);

  const open = async ({ partId, filename, mimeType }: Attachment) => {
    setOpeningId(partId);
    try {
      const data = (await sync.loadFiles(messageId, [partId])).get(partId);
      if (data === undefined) throw new Error('The file is missing');
      await openFile({ filename, mimeType, data });
    } catch (error) {
      if (error instanceof SessionStoppedError) return;
      console.warn('Could not open an attachment', error);
      notify('Could not open this file', 'Attachments are not saved on the device, so check your connection.');
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      className="flex-grow-0 mb-2"
      contentContainerStyle={{ paddingHorizontal: 24, gap: 8 }}
    >
      {attachments.map((attachment) => (
        <TouchableOpacity
          key={attachment.partId}
          accessibilityRole="button"
          accessibilityLabel={`Open ${attachment.filename}, ${formatFileSize(attachment.size)}`}
          disabled={openingId !== null}
          onPress={() => open(attachment)}
          className="flex-row items-center px-3 h-11 rounded-xl border border-line"
        >
          {openingId === attachment.partId ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <Feather name="paperclip" size={14} color={colors.muted} />
          )}
          <Text className="ml-2 text-ink text-xs">{attachment.filename}</Text>
          <Text className="ml-2 text-muted text-xs">{formatFileSize(attachment.size)}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}
