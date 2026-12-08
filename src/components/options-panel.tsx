import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedScrollView } from '@/components/themed-scroll-view';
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
  onPress: () => void;
};

const OptionRow = memo(function OptionRow({ label, description, onPress }: OptionRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.option,
        { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <View style={styles.optionText}>
        <ThemedText type="default">{label}</ThemedText>
        <ThemedText type="small" themeColor="textTertiary">
          {description}
        </ThemedText>
      </View>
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

      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <OptionRow label="Add apps" description="Choose what appears on Home" onPress={onAddApps} />
        <OptionRow
          label="New workspace"
          description="Create a folder for a group of apps"
          onPress={onCreateWorkspace}
        />
        <OptionRow
          label="Settings"
          description="Icons, home screen, privacy"
          onPress={onOpenSettings}
        />
      </ThemedScrollView>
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
