import { useOfferUndo } from '../components/UndoBar';
import { LabelChange } from '../gmail/labels';
import { MessageSummary } from '../gmail/types';
import { notify } from '../utils/notify';
import { useChangeLabels } from './useMail';

/** Archives or trashes a message, and offers to take it back. */
export function useMoveMessage() {
  const changeLabels = useChangeLabels();
  const offerUndo = useOfferUndo();

  const move = async (id: string, change: LabelChange, reverse: LabelChange, action: string, done: string) => {
    try {
      if (!(await changeLabels(id, change, action))) return;
      offerUndo({ text: done, undo: () => changeLabels(id, reverse, 'move this email back') });
    } catch (error) {
      console.warn('Could not move a message', error);
      notify('Something went wrong', `Could not ${action}. Please try again.`);
    }
  };

  return {
    archive: ({ id }: MessageSummary) =>
      move(id, { remove: ['INBOX'] }, { add: ['INBOX'] }, 'archive this email', 'Archived'),
    trash: ({ id, labelIds }: MessageSummary) =>
      move(
        id,
        { add: ['TRASH'], remove: ['INBOX'] },
        { add: labelIds.includes('INBOX') ? ['INBOX'] : [], remove: ['TRASH'] },
        'delete this email',
        'Moved to trash',
      ),
  };
}
