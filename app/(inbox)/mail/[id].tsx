import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { Avatar } from '../../../src/components/Avatar';
import { EmailBody } from '../../../src/components/EmailBody';
import { ErrorView } from '../../../src/components/ErrorView';
import { IconButton } from '../../../src/components/IconButton';
import { Spinner } from '../../../src/components/Spinner';
import { displayName } from '../../../src/gmail/address';
import { hasRemoteImages } from '../../../src/gmail/emailHtml';
import { isStarred, isUnread } from '../../../src/gmail/labels';
import { useChangeLabels, useMessage } from '../../../src/hooks/useMail';
import { useColors } from '../../../src/theme/useColors';

function Loading({ hasFailed, onRetry }: { hasFailed: boolean; onRetry: () => void }) {
  if (hasFailed) {
    return <ErrorView message="Could not load this email. You may be offline, or it was deleted." onRetry={onRetry} />;
  }
  return <Spinner />;
}

export default function MailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { summary, detail, hasFailed, retry } = useMessage(id);
  const changeLabels = useChangeLabels();
  const colors = useColors();
  const [showImages, setShowImages] = useState(false);

  // Once per visit, so that a refusal from Gmail does not start a loop.
  const markedRead = useRef(false);
  const needsMarking = detail ? isUnread(detail) : false;
  useEffect(() => {
    if (!needsMarking || markedRead.current) return;
    markedRead.current = true;
    changeLabels(id, { remove: ['UNREAD'] });
  }, [needsMarking, id, changeLabels]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const archive = () => {
    changeLabels(id, { remove: ['INBOX'] }, 'archive this email');
    goBack();
  };
  const trash = () => {
    changeLabels(id, { add: ['TRASH'], remove: ['INBOX'] }, 'delete this email');
    goBack();
  };
  const starred = summary ? isStarred(summary) : false;
  const toggleStar = () =>
    changeLabels(id, { [starred ? 'remove' : 'add']: ['STARRED'] }, 'update the star');

  const compose = (mode: 'reply' | 'forward') => router.push({ pathname: '/compose', params: { mode, id } });

  return (
    <SafeAreaView className="flex-1 bg-surface">
      <View className="px-6 py-3 flex-row justify-between items-center border-b border-line">
        <IconButton icon="arrow-back" label="Back" onPress={goBack} />
        {summary && (
          <View className="flex-row items-center gap-3">
            <IconButton
              icon={starred ? 'star' : 'star-outline'}
              label={starred ? 'Remove star' : 'Add star'}
              color={starred ? colors.star : undefined}
              onPress={toggleStar}
            />
            {summary.labelIds.includes('INBOX') && (
              <IconButton icon="archive-outline" label="Archive" onPress={archive} />
            )}
            <IconButton icon="trash-outline" label="Move to trash" onPress={trash} />
          </View>
        )}
      </View>

      {!summary ? (
        <Loading hasFailed={hasFailed} onRetry={retry} />
      ) : (
        <>
          <View className="px-6 pt-4 pb-3">
            <Text accessibilityRole="header" className="text-xl font-black text-ink mb-4">
              {summary.subject || '(no subject)'}
            </Text>
            <View className="flex-row items-center">
              <Avatar name={displayName(summary.from)} />
              <View className="ml-3 flex-1">
                <Text className="text-ink font-bold text-base" numberOfLines={1}>
                  {displayName(summary.from)}
                </Text>
                {/* The real address, so a made-up display name is easy to spot. */}
                <Text className="text-muted text-xs" numberOfLines={1}>
                  {summary.from.email}
                </Text>
                <Text className="text-muted text-xs" numberOfLines={1}>
                  To {summary.to.map(displayName).join(', ')} · {new Date(summary.date).toLocaleString()}
                </Text>
              </View>
            </View>
          </View>

          {!detail ? (
            <Loading hasFailed={hasFailed} onRetry={retry} />
          ) : (
            <>
              {!showImages && hasRemoteImages(detail.html) && (
                <View className="mx-6 mb-2 px-4 py-2 rounded-xl bg-raised flex-row items-center">
                  <Text className="flex-1 text-muted text-xs">Images are blocked so the sender can’t track you.</Text>
                  <TouchableOpacity accessibilityRole="button" onPress={() => setShowImages(true)} className="p-2">
                    <Text className="text-accent font-bold text-xs">Show images</Text>
                  </TouchableOpacity>
                </View>
              )}

              {detail.attachments.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  className="flex-grow-0 mb-2"
                  contentContainerStyle={{ paddingHorizontal: 24, gap: 8 }}
                >
                  {detail.attachments.map((attachment, index) => (
                    <View key={index} className="flex-row items-center px-3 py-2 rounded-xl border border-line">
                      <Feather name="paperclip" size={14} color={colors.muted} />
                      <Text className="ml-2 text-ink text-xs">{attachment.filename}</Text>
                    </View>
                  ))}
                </ScrollView>
              )}

              <View className="flex-1">
                <EmailBody message={detail} allowRemoteImages={showImages} />
              </View>

              <View className="flex-row gap-4 px-6 py-4 border-t border-line">
                {(['reply', 'forward'] as const).map((mode) => (
                  <TouchableOpacity
                    key={mode}
                    accessibilityRole="button"
                    onPress={() => compose(mode)}
                    className="flex-1 bg-raised border border-line py-3.5 rounded-full flex-row items-center justify-center"
                  >
                    <Feather name={mode === 'reply' ? 'corner-up-left' : 'corner-up-right'} size={16} color={colors.muted} />
                    <Text className="ml-2 text-ink font-bold text-sm">{mode === 'reply' ? 'Reply' : 'Forward'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}
        </>
      )}
    </SafeAreaView>
  );
}
