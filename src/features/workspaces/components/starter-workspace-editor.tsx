import { Pressable, StyleSheet, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { WorkspaceIconPicker } from '@/components/workspace-icon-picker';
import { Fonts, Radii, Spacing } from '@/constants/theme';
import type { WorkspaceIconId } from '@/constants/workspace-icons';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useTheme } from '@/hooks/use-theme';

type StarterWorkspaceEditorProps = {
  isNew: boolean;
  name: string;
  icon: WorkspaceIconId;
  appCount: number;
  onChangeName: (name: string) => void;
  onChangeIcon: (icon: WorkspaceIconId) => void;
  onChooseApps: () => void;
  onCancel: () => void;
  onSave: () => void;
};

export function StarterWorkspaceEditor({
  isNew,
  name,
  icon,
  appCount,
  onChangeName,
  onChangeIcon,
  onChooseApps,
  onCancel,
  onSave,
}: StarterWorkspaceEditorProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const keyboardHeight = useKeyboardHeight();
  const trimmed = name.trim();
  const canSave = trimmed.length > 0;

  return (
    <Screen>
      <ScreenHeader
        title={isNew ? 'New workspace' : 'Edit workspace'}
        actionLabel="Cancel"
        onAction={onCancel}
      />

      <ThemedScrollView
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="on-drag"
        scrollbarInsetBottom={keyboardHeight}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.five + keyboardHeight }]}>
        <ThemedText type="small" themeColor="textSecondary">
          A workspace is a folder of apps shown on Home.
        </ThemedText>

        <ThemedText type="section">NAME</ThemedText>
        <TextInput
          value={name}
          onChangeText={onChangeName}
          placeholder="Name"
          placeholderTextColor={theme.textTertiary}
          maxLength={40}
          autoFocus={isNew}
          returnKeyType="done"
          onSubmitEditing={canSave ? onSave : undefined}
          style={[styles.input, { backgroundColor: theme.backgroundElement, color: theme.text }]}
          accessibilityLabel="Workspace name"
        />

        <ThemedText type="section">ICON</ThemedText>
        <WorkspaceIconPicker selected={icon} onSelect={onChangeIcon} />

        <ThemedText type="section">APPS</ThemedText>
        <SettingsSection>
          <SettingsRow
            label={appCount === 0 ? 'Add apps' : `${appCount} ${appCount === 1 ? 'app' : 'apps'}`}
            description="Choose apps for this workspace."
            onPress={onChooseApps}
            accessibilityLabel={`Choose apps, ${appCount} selected`}
          />
        </SettingsSection>
      </ThemedScrollView>

      <Pressable
        onPress={canSave ? onSave : undefined}
        disabled={!canSave}
        accessibilityRole="button"
        accessibilityLabel="Save workspace"
        accessibilityState={{ disabled: !canSave }}
        style={({ pressed }) => [
          styles.submit,
          {
            backgroundColor: canSave ? theme.accent : theme.backgroundElement,
            height: 56,
            marginBottom: insets.bottom,
          },
          pressed && canSave && styles.pressed,
        ]}>
        <ThemedText type="smallBold" themeColor={canSave ? 'onAccent' : 'textTertiary'}>
          Save workspace
        </ThemedText>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  input: {
    fontFamily: Fonts.regular,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    minHeight: 52,
  },
  submit: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
