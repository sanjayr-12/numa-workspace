import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { backOrHome } from '@/features/preview/navigation';
import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { WorkspaceIconPicker } from '@/components/workspace-icon-picker';
import { Fonts, Radii, Spacing } from '@/constants/theme';
import { DEFAULT_WORKSPACE_ICON, type WorkspaceIconId } from '@/constants/workspace-icons';
import { useWorkspaceActions } from '@/features/workspaces/workspace-provider';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useTheme } from '@/hooks/use-theme';

const SUGGESTIONS = ['Work', 'Productivity', 'Learning', 'Personal', 'Deep Focus'];

export default function NewWorkspaceScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ packageName?: string }>();
  const theme = useTheme();
  const keyboardHeight = useKeyboardHeight();
  const { createWorkspace } = useWorkspaceActions();
  const initialPackage =
    typeof params.packageName === 'string' && params.packageName.length > 0
      ? params.packageName
      : null;

  const [name, setName] = useState('');
  const [icon, setIcon] = useState<WorkspaceIconId>(DEFAULT_WORKSPACE_ICON);

  const trimmed = name.trim();
  const canCreate = trimmed.length > 0;

  const submit = () => {
    if (!canCreate) {
      return;
    }
    const workspace = createWorkspace(trimmed, icon, initialPackage ? [initialPackage] : undefined);
    router.replace(`/workspace/folder?workspaceId=${workspace.id}`);
  };

  return (
    <Screen>
      <ScreenHeader
        title="New workspace"
        actionLabel="Cancel"
        onAction={() => backOrHome(router)}
      />

      <ThemedScrollView
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="on-drag"
        scrollbarInsetBottom={keyboardHeight}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.five + keyboardHeight }]}>
        <ThemedText type="small" themeColor="textSecondary">
          A workspace is a folder of apps shown on Home.
        </ThemedText>

        <ThemedText type="section" style={styles.sectionHeading}>
          NAME
        </ThemedText>

        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name"
          placeholderTextColor={theme.textTertiary}
          autoFocus
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={submit}
          style={[styles.input, { backgroundColor: theme.backgroundElement, color: theme.text }]}
          accessibilityLabel="Workspace name"
        />

        <View style={styles.suggestions}>
          {SUGGESTIONS.map((suggestion) => (
            <Pressable
              key={suggestion}
              onPress={() => setName(suggestion)}
              accessibilityRole="button"
              accessibilityLabel={`Use the name ${suggestion}`}
              style={({ pressed }) => [
                styles.chip,
                { borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="small" themeColor="textSecondary">
                {suggestion}
              </ThemedText>
            </Pressable>
          ))}
        </View>

        <ThemedText type="section" style={styles.sectionHeading}>
          ICON
        </ThemedText>

        <WorkspaceIconPicker selected={icon} onSelect={setIcon} />
      </ThemedScrollView>

      <Pressable
        onPress={submit}
        disabled={!canCreate}
        accessibilityRole="button"
        accessibilityLabel="Create workspace"
        accessibilityState={{ disabled: !canCreate }}
        style={({ pressed }) => [
          styles.submit,
          {
            backgroundColor: canCreate ? theme.accent : theme.backgroundElement,
            height: 56,
            marginBottom: insets.bottom,
          },
          pressed && canCreate && styles.pressed,
        ]}>
        <ThemedText type="smallBold" themeColor={canCreate ? 'onAccent' : 'textTertiary'}>
          Create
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
  sectionHeading: {
    marginTop: Spacing.two,
  },
  input: {
    fontFamily: Fonts.regular,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    minHeight: 52,
  },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    borderRadius: Radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    minHeight: 44,
    justifyContent: 'center',
  },
  submit: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
