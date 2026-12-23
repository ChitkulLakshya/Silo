import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMailSession } from '../auth/AuthContext';
import { Draft } from '../gmail/compose';
import { LabelChange } from '../gmail/labels';
import { MessageDetail } from '../gmail/types';

const PAGE = 20;
const SYNC_INTERVAL_MS = 60_000;

/** Everything read from the store. One change to the store refreshes whatever is on screen. */
const SAVED = 'saved';

/** Keeps mail current while the signed-in screens are open. Use once, in their layout. */
export function useKeepSynced() {
  const { store, sync } = useMailSession();
  const queryClient = useQueryClient();

  useEffect(
    () => store.subscribe(() => queryClient.invalidateQueries({ queryKey: [SAVED] })),
    [store, queryClient],
  );

  useEffect(() => {
    sync.sync();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') sync.sync();
    }, SYNC_INTERVAL_MS);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync.sync();
    });
    const network = Network.addNetworkStateListener(({ isConnected }) => {
      if (isConnected) sync.sync();
    });
    return () => {
      clearInterval(timer);
      appState.remove();
      network.remove();
    };
  }, [sync]);
}

export function useSyncStatus() {
  const { sync } = useMailSession();
  return useSyncExternalStore(sync.subscribe, sync.getStatus, sync.getStatus);
}

export function useAccount() {
  const { store } = useMailSession();
  return useQuery({ queryKey: [SAVED, 'account'], queryFn: store.getAccount }).data ?? '';
}

export function useUnreadCount() {
  const { store } = useMailSession();
  return useQuery({ queryKey: [SAVED, 'unread'], queryFn: () => store.getUnreadCount() }).data ?? null;
}

export function useMailbox(labelIds: string[]) {
  const { store, sync } = useMailSession();
  const [limit, setLimit] = useState(PAGE);
  const { data, isFetching } = useQuery({
    queryKey: [SAVED, 'mailbox', labelIds, limit],
    queryFn: () => store.getMailbox(labelIds, limit),
    placeholderData: keepPreviousData,
  });

  const { mutate: open, isError: hasFailed } = useMutation({ mutationFn: () => sync.openMailbox(labelIds) });
  const {
    mutate: fetchOlder,
    reset: allowOlder,
    isPending: isLoadingMore,
    isError: olderFailed,
  } = useMutation({ mutationFn: () => sync.loadOlder(labelIds) });

  const isMissing = data?.isLoaded === false;
  useEffect(() => {
    if (isMissing) open();
  }, [isMissing, open]);

  // Whenever the device holds less than was asked for, get older mail until it does or there is
  // none left. The list cannot be relied on to ask again: it only does so after it has grown.
  const needsOlder = Boolean(data?.isLoaded && !data.isComplete && data.messages.length < limit);
  const canFetchOlder = needsOlder && !isFetching && !isLoadingMore && !olderFailed;
  useEffect(() => {
    if (canFetchOlder) fetchOlder();
  }, [canFetchOlder, fetchOlder]);

  // Pick up whatever failed once Gmail can be reached again.
  useEffect(
    () =>
      sync.subscribe(() => {
        const { isSyncing, problem } = sync.getStatus();
        if (isSyncing || problem) return;
        if (olderFailed) allowOlder();
        if (isMissing && hasFailed) open();
      }),
    [sync, olderFailed, allowOlder, isMissing, hasFailed, open],
  );

  const loadMore = () => {
    if (olderFailed) allowOlder();
    else if (data && data.messages.length >= limit) setLimit(limit + PAGE);
  };

  return {
    messages: data?.messages ?? [],
    isLoading: !data?.isLoaded && !hasFailed,
    hasFailed: isMissing && hasFailed,
    retry: open,
    loadMore,
    isLoadingMore,
  };
}

/** Shows matches in saved mail at once, then Gmail's own results when they arrive. */
export function useSearch(text: string) {
  const { store, sync } = useMailSession();
  const local = useQuery({ queryKey: [SAVED, 'search', text], queryFn: () => store.search(text) });
  const remote = useInfiniteQuery({
    queryKey: ['gmailSearch', text],
    queryFn: ({ pageParam }) => sync.search(text, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextPageToken,
    staleTime: 60_000,
    retry: false,
  });

  const ids = remote.data?.pages.flatMap((page) => page.ids);
  const found = useQuery({
    queryKey: [SAVED, 'messages', ids],
    queryFn: () => store.getMessages(ids!),
    enabled: ids !== undefined,
    placeholderData: keepPreviousData,
  });

  return {
    messages: found.data ?? local.data ?? [],
    isSearching: remote.isPending || (ids !== undefined && found.isPending),
    /** Gmail could not be asked, so only saved mail was searched. */
    isLocalOnly: remote.isError,
    loadMore: () => {
      if (remote.hasNextPage && !remote.isFetchingNextPage) remote.fetchNextPage();
    },
    isLoadingMore: remote.isFetchingNextPage,
  };
}

export function useMessage(id: string | undefined) {
  const { store, sync } = useMailSession();
  const { data } = useQuery({
    queryKey: [SAVED, 'message', id],
    queryFn: () => store.getMessage(id!),
    enabled: id !== undefined,
  });
  const { mutate: download, isError: hasFailed } = useMutation({
    mutationFn: async (messageId: string) => {
      if (!(await sync.loadBody(messageId))) throw new Error('This email no longer exists');
    },
  });

  const isMissing = data !== undefined && !data?.detail;
  const load = useCallback(() => {
    if (id) download(id);
  }, [id, download]);
  useEffect(() => {
    if (isMissing) load();
  }, [isMissing, load]);

  return {
    /** Available before the body, so the screen can show who it is from. */
    summary: data?.summary,
    detail: data?.detail ?? undefined,
    hasFailed: isMissing && hasFailed,
    retry: load,
  };
}

/** Pictures placed in the text of a message, by part ID. The text can be read before they arrive. */
export function useInlineImages(message: MessageDetail | undefined) {
  const { sync } = useMailSession();
  const partIds = message?.inlineImages.map((image) => image.partId) ?? [];
  return useQuery({
    queryKey: ['inlineImages', message?.id],
    queryFn: () => sync.loadFiles(message!.id, partIds),
    enabled: partIds.length > 0,
  }).data;
}

/**
 * Marks read, stars, archives or trashes. Saved at once, and delivered now or when next online.
 * Resolves false if the message is no longer here.
 * `action` completes "Could not ..." if Gmail refuses; leave it out to fail quietly.
 */
export function useChangeLabels() {
  const { store, sync } = useMailSession();
  return useCallback(
    async (id: string, change: LabelChange, action?: string) => {
      const isChanged = await store.changeLabels(id, change, action ?? null);
      sync.sync();
      return isChanged;
    },
    [store, sync],
  );
}

export function useOutbox() {
  const { store } = useMailSession();
  return useQuery({ queryKey: [SAVED, 'outbox'], queryFn: () => store.getOutbox() }).data ?? [];
}

export function useOutboxItem(id: number | undefined) {
  const { store } = useMailSession();
  return useQuery({
    queryKey: [SAVED, 'outboxItem', id],
    queryFn: () => store.getOutboxItem(id!),
    enabled: id !== undefined,
  }).data;
}

export function useOutboxActions() {
  const { store, sync } = useMailSession();
  return {
    send: async (draft: Draft, editedId?: number) => {
      await store.queueMessage(draft, editedId);
      sync.sync();
    },
    /** Takes a message out of the queue while it is edited. Resolves false if it is already on its way. */
    hold: (id: number) => store.holdMessage(id, 'Not sent yet.'),
    discard: (id: number) => store.discardMessage(id),
  };
}
