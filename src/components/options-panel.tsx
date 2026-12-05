import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type OptionsPanelProps = {
  onOpenSettings: () => void;
  onCreateWorkspace: () => void;
  onClose: () => void;
};

type OptionRowProps = {
  label: string;
  description: string;
  disabled?: boolean;
  onPress?: () => void;
};

function OptionRow({ label, description, disabled, onPress }: OptionRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.option,
        { backgroundColor: theme.backgroundElement },
        pressed && !disabled && styles.pressed,
      ]}>
      <View style={styles.optionText}>
        <ThemedText type="default" themeColor={disabled ? 'textTertiary' : 'text'}>
          {label}
        </ThemedText>
        <ThemedText type="small" themeColor="textTertiary">
          {description}
        </ThemedText>
      </View>
      {disabled ? (
        <ThemedText type="small" themeColor="textTertiary">
          Later
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

export function OptionsPanel({ onOpenSettings, onCreateWorkspace, onClose }: OptionsPanelProps) {
  const insets = useSafeAreaInsets();

  return (
    <ThemedView style={[styles.container, { paddingBottom: insets.bottom + Spacing.four }]}>
      <View style={styles.header}>
        <ThemedText type="subtitle">Options</ThemedText>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close options"
          hitSlop={Spacing.two}
          style={styles.closeAction}>
          <ThemedText type="small" themeColor="textSecondary">
            Close
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.list}>
        <OptionRow
          label="New workspace"
          description="Group apps for a different context"
          disabled
          onPress={onCreateWorkspace}
        />
        <OptionRow
          label="Settings"
          description="Workspaces, icons, home screen"
          onPress={onOpenSettings}
        />
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.three,
  },
  closeAction: {
    minHeight: 44,
    justifyContent: 'center',
  },
  list: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  option: {
    minHeight: 64,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  optionText: {
    flex: 1,
    gap: Spacing.half,
  },
  pressed: {
    opacity: 0.55,
  },
});
