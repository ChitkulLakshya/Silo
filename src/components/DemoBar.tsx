import { useSyncExternalStore } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useMailSession } from '../auth/AuthContext';
import { DemoGmail } from '../demo/demoGmail';

export function DemoBar({ demo }: { demo: DemoGmail }) {
  const { sync } = useMailSession();
  const isOffline = useSyncExternalStore(demo.subscribe, demo.getIsOffline, demo.getIsOffline);

  const toggle = () => {
    demo.setIsOffline(!isOffline);
    sync.sync();
  };

  return (
    <View className="px-6 py-2 flex-row items-center bg-[#0F2A5F]">
      <Text className="flex-1 text-white text-xs">
        <Text className="font-bold">Demo.</Text> Made-up mail; nothing you send goes anywhere.
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={toggle}
        hitSlop={8}
        className="ml-3 px-3 py-1.5 rounded-full bg-[#FFFFFF]"
      >
        <Text className="text-[#0F2A5F] font-bold text-xs">{isOffline ? 'Go online' : 'Go offline'}</Text>
      </TouchableOpacity>
    </View>
  );
}
