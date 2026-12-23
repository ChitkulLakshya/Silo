import { useOfferUndo } from '../components/UndoBar';
import { MessageSummary } from '../gmail/types';
import { useChangeLabels } from './useMail';

/** Archives or trashes a message, and offers to take it back. */
export function useMoveMessage() {
  const changeLabels = useChangeLabels();
  const offerUndo = useOfferUndo();

  return {
    archive: ({ id }: MessageSummary) => {
      changeLabels(id, { remove: ['INBOX'] }, 'archive this email');
      offerUndo({
        text: 'Archived',
        undo: () => changeLabels(id, { add: ['INBOX'] }, 'move this email back'),
      });
    },
    trash: ({ id, labelIds }: MessageSummary) => {
      const wasInInbox = labelIds.includes('INBOX');
      changeLabels(id, { add: ['TRASH'], remove: ['INBOX'] }, 'delete this email');
      offerUndo({
        text: 'Moved to trash',
        undo: () =>
          changeLabels(id, { add: wasInInbox ? ['INBOX'] : [], remove: ['TRASH'] }, 'move this email back'),
      });
    },
  };
}
