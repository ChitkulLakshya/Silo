import { Text, View } from 'react-native';

const COLORS = ['#A8E6CF', '#DCEDC1', '#FFD3B6', '#FFAAA6', '#D1A3F4', '#A3D2F4', '#F4D3A3', '#A3F4DF'];

/**
 * Initials only. Showing a brand's logo because a sender's name contains "Google" would
 * lend that brand's credibility to anyone who types it.
 */
export function Avatar({ name }: { name: string }) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/);
  const initials = words.slice(0, 2).map((word) => [...word][0] ?? '').join('').toUpperCase();
  const hash = [...name].reduce((sum, char) => (sum * 31 + char.codePointAt(0)!) % 9973, 0);

  return (
    <View
      // Repeats the name beside it.
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="w-11 h-11 rounded-full items-center justify-center"
      style={{ backgroundColor: COLORS[hash % COLORS.length] }}
    >
      <Text className="text-[#1F2937] font-extrabold text-sm">{initials || '?'}</Text>
    </View>
  );
}
