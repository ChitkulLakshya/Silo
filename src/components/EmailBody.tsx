import { Linking, useColorScheme } from 'react-native';
import { WebView, WebViewProps } from 'react-native-webview';
import { EmailBodyProps } from './EmailBody.types';
import { buildEmailDocument } from '../gmail/emailHtml';
import { dark, light } from '../theme/palette';

const handleNavigation: WebViewProps['onShouldStartLoadWithRequest'] = ({ url, navigationType }) => {
  if (url.startsWith('about:')) return true;
  // Android reports every navigation as "other". With scripts, frames, forms and meta
  // refresh all blocked, a tapped link is the only kind left there.
  const isTap = navigationType === 'click' || navigationType === 'other';
  if (isTap && /^(https?|mailto):/i.test(url)) Linking.openURL(url).catch(console.warn);
  return false;
};

export function EmailBody({ message, allowRemoteImages }: EmailBodyProps) {
  const isDark = useColorScheme() === 'dark';
  return (
    <WebView
      source={{ html: buildEmailDocument(message, { allowRemoteImages, isDark }) }}
      javaScriptEnabled={false}
      domStorageEnabled={false}
      allowFileAccess={false}
      setSupportMultipleWindows={false}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={handleNavigation}
      style={{ flex: 1, backgroundColor: (isDark && !message.html ? dark : light).surface }}
    />
  );
}
