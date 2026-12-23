import { useColorScheme } from 'react-native';
import { EmailBodyProps } from './EmailBody.types';
import { buildEmailDocument } from '../gmail/emailHtml';

/** The empty-by-default sandbox disables scripts and isolates the email from the app's origin. */
export function EmailBody({ message, allowRemoteImages }: EmailBodyProps) {
  const isDark = useColorScheme() === 'dark';
  return (
    <iframe
      title="Message body"
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      srcDoc={buildEmailDocument(message, { allowRemoteImages, linkTarget: '_blank', isDark })}
      style={{ flex: 1, border: 'none', width: '100%' }}
    />
  );
}
