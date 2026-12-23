import { useColorScheme } from 'react-native';
import { dark, light } from './palette';

/** For icons and other places that take a colour rather than a class. Follows the device's theme. */
export const useColors = () => (useColorScheme() === 'dark' ? dark : light);
