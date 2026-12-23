import { MessageSummary } from './types';

export interface LabelChange {
  add?: string[];
  remove?: string[];
}

export const isUnread = (message: MessageSummary) => message.labelIds.includes('UNREAD');
export const isStarred = (message: MessageSummary) => message.labelIds.includes('STARRED');

export function applyLabelChange<T extends MessageSummary>(message: T, { add = [], remove = [] }: LabelChange): T {
  const kept = message.labelIds.filter((label) => !remove.includes(label) && !add.includes(label));
  return { ...message, labelIds: [...kept, ...add] };
}

/** Whether a message still belongs in a list that requires these labels. */
export const belongsInList = (message: MessageSummary, requiredLabels: string[]) =>
  !message.labelIds.includes('TRASH') && requiredLabels.every((label) => message.labelIds.includes(label));
