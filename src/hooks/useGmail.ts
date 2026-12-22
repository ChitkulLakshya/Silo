import { InfiniteData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { MessagePage, MessageQuery } from '../gmail/client';
import { Draft } from '../gmail/compose';
import { applyLabelChange, belongsInList, LabelChange } from '../gmail/labels';
import { MessageDetail } from '../gmail/types';
import { notify } from '../utils/notify';

const keys = {
  profile: ['profile'],
  unread: ['unread'],
  lists: ['messages'],
  list: (query: MessageQuery) => ['messages', query],
  message: (id: string) => ['message', id],
};

export function useProfile() {
  const { gmail } = useAuth();
  return useQuery({ queryKey: keys.profile, queryFn: gmail.getProfile, staleTime: Infinity });
}

export function useUnreadCount() {
  const { gmail } = useAuth();
  return useQuery({ queryKey: keys.unread, queryFn: gmail.getUnreadCount });
}

export function useMessages(query: MessageQuery) {
  const { gmail } = useAuth();
  return useInfiniteQuery({
    queryKey: keys.list(query),
    queryFn: ({ pageParam }) => gmail.listMessages(query, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextPageToken,
    staleTime: 60_000,
  });
}

export function useMessage(id: string | undefined) {
  const { gmail } = useAuth();
  return useQuery({
    queryKey: keys.message(id ?? ''),
    queryFn: () => gmail.getMessage(id!),
    enabled: Boolean(id),
    staleTime: 5 * 60_000,
  });
}

type LabelMutation = LabelChange & {
  id: string;
  /** Completes "Could not …" when the change fails. Omit to fail quietly. */
  action?: string;
};

/** Marks read, stars, archives or trashes. Every cached copy updates at once and is refetched on failure. */
export function useChangeLabels() {
  const { gmail } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, add, remove }: LabelMutation) => gmail.changeLabels(id, { add, remove }),
    onMutate: async ({ id, add, remove }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: keys.lists }),
        queryClient.cancelQueries({ queryKey: keys.message(id) }),
      ]);

      queryClient.setQueryData<MessageDetail>(
        keys.message(id),
        (message) => message && applyLabelChange(message, { add, remove }),
      );

      const lists = queryClient.getQueriesData<InfiniteData<MessagePage>>({ queryKey: keys.lists });
      for (const [queryKey, data] of lists) {
        if (!data) continue;
        const { labelIds } = queryKey[1] as MessageQuery;
        queryClient.setQueryData<InfiniteData<MessagePage>>(queryKey, {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            messages: page.messages.flatMap((message) => {
              if (message.id !== id) return [message];
              const changed = applyLabelChange(message, { add, remove });
              return belongsInList(changed, labelIds) ? [changed] : [];
            }),
          })),
        });
      }
    },
    // Refetching, rather than restoring a snapshot, cannot undo another change made meanwhile.
    onError: (_error, { id, action }) => {
      queryClient.invalidateQueries({ queryKey: keys.lists });
      queryClient.invalidateQueries({ queryKey: keys.message(id) });
      if (action) notify('Something went wrong', `Could not ${action}. Please try again.`);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.unread }),
  });
}

export function useSendMessage() {
  const { gmail } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (draft: Draft) => gmail.send(draft),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.lists }),
  });
}
