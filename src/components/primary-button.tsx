import { TouchableOpacity, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Control, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type PrimaryButtonProps = {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  accessibilityLabel,
  style,
}: PrimaryButtonProps) {
  const theme = useTheme();

  return (
    <TouchableOpacity
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      activeOpacity={0.55}
      style={[
        styles.button,
        { backgroundColor: disabled ? theme.backgroundElement : theme.accent },
        style,
      ]}>
      <ThemedText type="smallBold" themeColor={disabled ? 'textTertiary' : 'onAccent'}>
        {label}
      </ThemedText>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: Control.minHeight,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
