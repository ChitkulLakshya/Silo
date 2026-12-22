import { ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Composer } from '../../src/components/Composer';
import { ErrorView } from '../../src/components/ErrorView';
import { ComposeMode, createDraft } from '../../src/gmail/compose';
import { useMessage, useProfile } from '../../src/hooks/useGmail';

export default function ComposeScreen() {
  const router = useRouter();
  const { mode = 'new', id } = useLocalSearchParams<{ mode?: ComposeMode; id?: string }>();
  const original = useMessage(id);
  const profile = useProfile();

  // A reply needs the original, and our own address to tell who the other person is.
  const isWaiting = Boolean(id) && (original.isPending || profile.isPending);
  const hasFailed = Boolean(id) && !(original.data && profile.data);
  const ownEmail = profile.data?.emailAddress ?? '';

  return (
    <SafeAreaView className="flex-1 bg-white">
      {isWaiting ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0B69FF" />
        </View>
      ) : hasFailed ? (
        <ErrorView
          message="Could not load the original email."
          onRetry={() => {
            original.refetch();
            profile.refetch();
          }}
        />
      ) : (
        <Composer
          initialDraft={createDraft(mode, original.data, ownEmail)}
          from={ownEmail}
          omitsAttachments={mode === 'forward' && Boolean(original.data?.attachments.length)}
          onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      )}
    </SafeAreaView>
  );
}
