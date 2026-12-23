import { ComponentProps } from 'react';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '../theme/useColors';

interface IconButtonProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  color?: string;
  disabled?: boolean;
}

export function IconButton({ icon, label, onPress, color, disabled }: IconButtonProps) {
  const colors = useColors();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      className="w-11 h-11 items-center justify-center rounded-full bg-raised disabled:opacity-40"
    >
      <Ionicons name={icon} size={20} color={color ?? colors.muted} />
    </TouchableOpacity>
  );
}
