import { ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Composer } from '../../src/components/Composer';
import { ErrorView } from '../../src/components/ErrorView';
import { ComposeMode, createDraft } from '../../src/gmail/compose';
import { useAccount, useMessage, useOutboxItem } from '../../src/hooks/useMail';

export default function ComposeScreen() {
  const router = useRouter();
  const { mode = 'new', id } = useLocalSearchParams<{ mode?: ComposeMode | 'edit'; id?: string }>();
  const isEditing = mode === 'edit';
  const from = useAccount();
  const { detail: original, hasFailed, retry } = useMessage(isEditing ? undefined : id);
  const queued = useOutboxItem(isEditing ? Number(id) : undefined);

  const draft = isEditing ? queued?.draft : id && !original ? undefined : createDraft(mode, original, from);

  return (
    <SafeAreaView className="flex-1 bg-white">
      {draft && from ? (
        <Composer
          initialDraft={draft}
          from={from}
          editedId={isEditing ? Number(id) : undefined}
          omitsAttachments={mode === 'forward' && Boolean(original?.attachments.length)}
          onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      ) : hasFailed ? (
        <ErrorView message="Connect to load the original email." onRetry={retry} />
      ) : (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0B69FF" />
        </View>
      )}
    </SafeAreaView>
  );
}
