import { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radii } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type QuickActionProps = {
  label: string;
  accessibilityLabel: string;
  onPress: () => void | Promise<boolean>;
};

/**
 * The two shortcuts that stay outside the workspace grid. Both take the same tap, so they are
 * rendered identically to keep the footer balanced.
 */
export const QuickAction = memo(function QuickAction({
  label,
  accessibilityLabel,
  onPress,
}: QuickActionProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={() => {
        void onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <ThemedText type="small">{label}</ThemedText>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  button: {
    flex: 1,
    minHeight: 48,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
