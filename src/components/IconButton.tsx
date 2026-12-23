import { ComponentProps } from 'react';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface IconButtonProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
}

export function IconButton({ icon, label, onPress, color = '#4B5563', disabled }: IconButtonProps) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      className="w-11 h-11 items-center justify-center rounded-full bg-gray-100 disabled:opacity-40"
    >
      <Ionicons name={icon} size={20} color={color} />
    </TouchableOpacity>
  );
}
