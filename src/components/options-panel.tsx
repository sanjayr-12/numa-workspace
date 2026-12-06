import { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type OptionsPanelProps = {
  onAddApps: () => void;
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

const OptionRow = memo(function OptionRow({
  label,
  description,
  disabled,
  onPress,
}: OptionRowProps) {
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
});

export function OptionsPanel({
  onAddApps,
  onOpenSettings,
  onCreateWorkspace,
  onClose,
}: OptionsPanelProps) {
  const insets = useSafeAreaInsets();

  return (
    <Screen>
      <ScreenHeader title="Options" actionLabel="Close" onAction={onClose} />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}
        showsVerticalScrollIndicator={false}>
        <OptionRow
          label="Add apps"
          description="Choose what belongs in this workspace"
          onPress={onAddApps}
        />
        <OptionRow
          label="New workspace"
          description="Group apps for a different context"
          disabled
          onPress={onCreateWorkspace}
        />
        <OptionRow
          label="Settings"
          description="Icons, home screen, privacy"
          onPress={onOpenSettings}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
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
