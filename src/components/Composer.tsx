import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { isValidEmail, parseAddressList } from '../gmail/address';
import { Draft } from '../gmail/compose';
import { useOutboxActions } from '../hooks/useMail';
import { useColors } from '../theme/useColors';
import { confirm } from '../utils/notify';
import { IconButton } from './IconButton';

interface ComposerProps {
  initialDraft: Draft;
  from: string;
  /** Set when this changes a message already in the Outbox. */
  editedId?: number;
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

export function Composer({ initialDraft, from, editedId, omitsAttachments, onClose }: ComposerProps) {
  // An update to the original must not reset what the user has typed, so keep the first draft.
  const [original] = useState(initialDraft);
  const [draft, setDraft] = useState(original);
  const [problem, setProblem] = useState<string | null>(null);
  const { send } = useOutboxActions();
  const colors = useColors();

  const update = (change: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...change }));
    setProblem(null);
  };

  // Saved to the Outbox first, so it is safe to leave even without a connection.
  const deliver = () =>
    send(draft, editedId).then(onClose, () => setProblem('Could not save this email. Please try again.'));

  const handleSend = () => {
    const found = findProblem(draft);
    if (found) setProblem(found);
    else if (!draft.subject.trim()) confirm('No subject', 'Send this without a subject?', 'Send', deliver);
    else deliver();
  };

  const handleClose = () => {
    const isEdited =
      draft.to !== original.to || draft.subject !== original.subject || draft.body !== original.body;
    if (isEdited) {
      const message = editedId ? 'The email stays in your Outbox, unsent.' : 'It has not been sent and will be lost.';
      confirm(editedId ? 'Discard changes?' : 'Discard this email?', message, 'Discard', onClose);
    } else {
      onClose();
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 bg-surface">
      <View className="flex-row justify-between items-center px-6 py-3 border-b border-line">
        <IconButton icon="close" label="Close" onPress={handleClose} />
        <Text accessibilityRole="header" className="text-lg font-black text-ink">
          Compose
        </Text>
        <IconButton icon="send" label="Send" color={colors.accent} onPress={handleSend} />
      </View>

      {problem && (
        <Text accessibilityRole="alert" className="px-6 py-3 bg-danger-soft text-danger text-sm font-semibold">
          {problem}
        </Text>
      )}
      {omitsAttachments && (
        <Text className="px-6 py-3 bg-warning-soft text-warning text-sm">
          The original’s attachments won’t be included.
        </Text>
      )}

      <View className="flex-1 px-6 pt-2">
        <View className="flex-row items-center border-b border-line py-3">
          <Text className="text-muted font-bold text-sm w-16">From</Text>
          <Text className="text-ink text-sm flex-1" numberOfLines={1}>
            {from}
          </Text>
        </View>
        <View className="flex-row items-center border-b border-line py-3">
          <Text className="text-muted font-bold text-sm w-16">To</Text>
          <TextInput
            accessibilityLabel="To"
            placeholder="name@company.com"
            placeholderTextColor={colors.muted}
            value={draft.to}
            onChangeText={(to) => update({ to })}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            className="text-ink text-sm flex-1 p-0"
          />
        </View>
        <View className="flex-row items-center border-b border-line py-3">
          <Text className="text-muted font-bold text-sm w-16">Subject</Text>
          <TextInput
            accessibilityLabel="Subject"
            value={draft.subject}
            onChangeText={(subject) => update({ subject })}
            className="text-ink text-sm flex-1 p-0"
          />
        </View>
        <TextInput
          accessibilityLabel="Message"
          placeholder="Write your message"
          placeholderTextColor={colors.muted}
          value={draft.body}
          onChangeText={(body) => update({ body })}
          multiline
          textAlignVertical="top"
          className="text-ink text-sm flex-1 py-4"
        />
      </View>
    </KeyboardAvoidingView>
  );
}
