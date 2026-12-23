import { Platform } from 'react-native';

const KEY = 'silo-demo';
const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';

/** A web address ending in ?demo opens straight into the demo, and a reload stays in it. */
export const isDemoLink = () =>
  isWeb && (new URLSearchParams(window.location.search).has('demo') || sessionStorage.getItem(KEY) !== null);

export function rememberDemo(isDemo: boolean) {
  if (!isWeb) return;
  if (isDemo) sessionStorage.setItem(KEY, '1');
  else sessionStorage.removeItem(KEY);
}
