import { Platform } from 'react-native';

/** A web address ending in ?demo opens straight into the demo, for sharing. */
export const isDemoLink = () =>
  Platform.OS === 'web' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo');
