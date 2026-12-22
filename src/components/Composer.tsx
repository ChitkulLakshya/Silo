import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { isValidEmail, parseAddressList } from '../gmail/address';
import { Draft } from '../gmail/compose';
import { useSendMessage } from '../hooks/useGmail';
import { confirm } from '../utils/notify';
import { IconButton } from './IconButton';

interface ComposerProps {
  initialDraft: Draft;
  from: string;
  /** Forwards are plain text, so say when the original's files are left behind. */
  omitsAttachments: boolean;
  onClose: () => void;
}

function findProblem(draft: Draft): string | null {
  const recipients = parseAddressList(draft.to);
  if (recipients.length === 0) return 'Add at least one recipient.';
  const invalid = recipients.find(({ email }) => !isValidEmail(email));
  return invalid ? `“${invalid.email}” is not a valid email address.` : null;
}

export function Composer({ initialDraft, from, omitsAttachments, onClose }: ComposerProps) {
  // Refetching the original must not reset what the user has typed, so keep the first draft.
  const [original] = useState(initialDraft);
  const [draft, setDraft] = useState(original);
  const [problem, setProblem] = useState<string | null>(null);
  const { mutate: send, isPending } = useSendMessage();

  const update = (change: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setProblem(null);
  };

  const deliver = () =>
    send(draft, {
      onSuccess: onClose,
      onError: () => setProblem('Could not send. Your message is still here, so please try again.'),
    });

  const handleSend = () => {
    const found = findProblem(draft);
    if (found) setProblem(found);
    else if (!draft.subject.trim()) confirm('No subject', 'Send this without a subject?', 'Send', deliver);
    else deliver();
  };

  const handleClose = () => {
    const isEdited =
      draft.to !== original.to || draft.subject !== original.subject || draft.body !== original.body;
    if (isEdited) confirm('Discard this email?', 'It has not been sent and will be lost.', 'Discard', onClose);
    else onClose();
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 bg-white">
      <View className="flex-row justify-between items-center px-6 py-3 border-b border-gray-100">
        <IconButton icon="close" label="Close" onPress={handleClose} />
        <Text accessibilityRole="header" className="text-lg font-black text-gray-900">
          Compose
        </Text>
        {isPending ? (
          <ActivityIndicator className="w-11 h-11" color="#0B69FF" />
        ) : (
          <IconButton icon="send" label="Send" color="#0B69FF" onPress={handleSend} />
        )}
      </View>

      {problem && (
        <Text accessibilityRole="alert" className="px-6 py-3 bg-red-50 text-red-700 text-sm font-semibold">
          {problem}
        </Text>
      )}
      {omitsAttachments && (
        <Text className="px-6 py-3 bg-amber-50 text-amber-800 text-sm">
          The original’s attachments won’t be included.
        </Text>
      )}

      <View className="flex-1 px-6 pt-2">
        <View className="flex-row items-center border-b border-gray-100 py-3">
          <Text className="text-gray-500 font-bold text-sm w-16">From</Text>
          <Text className="text-gray-800 text-sm flex-1" numberOfLines={1}>
            {from}
          </Text>
        </View>
        <View className="flex-row items-center border-b border-gray-100 py-3">
          <Text className="text-gray-500 font-bold text-sm w-16">To</Text>
          <TextInput
            accessibilityLabel="To"
            placeholder="name@company.com"
            placeholderTextColor="#6B7280"
            value={draft.to}
            onChangeText={(to) => update({ to })}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            className="text-gray-800 text-sm flex-1 p-0"
          />
        </View>
        <View className="flex-row items-center border-b border-gray-100 py-3">
          <Text className="text-gray-500 font-bold text-sm w-16">Subject</Text>
          <TextInput
            accessibilityLabel="Subject"
            value={draft.subject}
            onChangeText={(subject) => update({ subject })}
            className="text-gray-800 text-sm flex-1 p-0"
          />
        </View>
        <TextInput
          accessibilityLabel="Message"
          placeholder="Write your message"
          placeholderTextColor="#6B7280"
          value={draft.body}
          onChangeText={(body) => update({ body })}
          multiline
          textAlignVertical="top"
          className="text-gray-800 text-sm flex-1 py-4"
        />
      </View>
    </KeyboardAvoidingView>
  );
}
