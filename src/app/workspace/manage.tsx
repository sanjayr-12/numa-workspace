import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { backOrHome } from '@/features/preview/navigation';
import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { WorkspaceIconPicker } from '@/components/workspace-icon-picker';
import { Fonts, Radii, Spacing } from '@/constants/theme';
import { DEFAULT_WORKSPACE_ICON, type WorkspaceIconId } from '@/constants/workspace-icons';
import { useApps } from '@/features/apps/apps-provider';
import { buildShortcutItemMap, isLauncherItemAvailable } from '@/features/apps/launcher-items';
import {
  useWorkspaceActions,
  useWorkspaceFolders,
  useWorkspaceShortcutItems,
} from '@/features/workspaces/workspace-provider';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useTheme } from '@/hooks/use-theme';

export default function ManageWorkspaceScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useTheme();
  const keyboardHeight = useKeyboardHeight();

  const params = useLocalSearchParams<{ workspaceId?: string }>();
  const workspaces = useWorkspaceFolders();
  const shortcutItems = useWorkspaceShortcutItems();
  const { updateWorkspace, deleteWorkspace, setWorkspaceApps } = useWorkspaceActions();
  const { appsByPackage, ready } = useApps();

  const workspace = workspaces.find((candidate) => candidate.id === params.workspaceId);

  const [name, setName] = useState(workspace?.name ?? '');
  const [icon, setIcon] = useState<WorkspaceIconId>(workspace?.icon ?? DEFAULT_WORKSPACE_ICON);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const shortcutsByKey = useMemo(() => buildShortcutItemMap(shortcutItems), [shortcutItems]);

  const unavailable = useMemo(() => {
    if (!workspace || !ready) {
      return [];
    }
    return workspace.appPackages.filter(
      (itemKey) => !isLauncherItemAvailable(itemKey, appsByPackage, shortcutsByKey)
    );
  }, [workspace, appsByPackage, shortcutsByKey, ready]);

  if (!workspace) {
    return (
      <Screen>
        <ScreenHeader
          title="Edit workspace"
          actionLabel="Cancel"
          onAction={() => backOrHome(router)}
        />
        <View style={styles.content}>
          <ThemedText type="small" themeColor="textTertiary">
            This workspace no longer exists.
          </ThemedText>
        </View>
      </Screen>
    );
  }

  const trimmed = name.trim();
  const canSave = trimmed.length > 0 && (trimmed !== workspace.name || icon !== workspace.icon);

  const save = () => {
    if (canSave) {
      updateWorkspace(workspace.id, { name: trimmed, icon });
    }
    backOrHome(router);
  };

  const removeUnavailable = () => {
    if (!ready) {
      return;
    }
    setWorkspaceApps(
      workspace.id,
      workspace.appPackages.filter((itemKey) =>
        isLauncherItemAvailable(itemKey, appsByPackage, shortcutsByKey)
      )
    );
  };

  const remove = () => {
    deleteWorkspace(workspace.id);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  return (
    <Screen>
      <ScreenHeader
        title="Edit workspace"
        actionLabel="Cancel"
        onAction={() => backOrHome(router)}
      />

      <ThemedScrollView
        keyboardShouldPersistTaps="always"
        keyboardDismissMode="on-drag"
        scrollbarInsetBottom={keyboardHeight}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.five + keyboardHeight }]}>
        <ThemedText type="section" style={styles.sectionHeading}>
          NAME
        </ThemedText>

        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name"
          placeholderTextColor={theme.textTertiary}
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={save}
          style={[styles.input, { backgroundColor: theme.backgroundElement, color: theme.text }]}
          accessibilityLabel="Workspace name"
        />

        <ThemedText type="section" style={styles.sectionHeading}>
          ICON
        </ThemedText>

        <WorkspaceIconPicker selected={icon} onSelect={setIcon} />

        <ThemedText type="section" style={styles.sectionHeading}>
          APPS
        </ThemedText>

        <Pressable
          onPress={() => router.push(`/picker?workspaceId=${workspace.id}`)}
          accessibilityRole="button"
          accessibilityLabel="Edit the apps in this workspace"
          style={({ pressed }) => [
            styles.button,
            { borderColor: theme.border },
            pressed && styles.pressed,
          ]}>
          <ThemedText type="small">
            {workspace.appPackages.length === 0
              ? 'Add apps'
              : `${workspace.appPackages.length} apps selected`}
          </ThemedText>
        </Pressable>

        {unavailable.length > 0 ? (
          <>
            <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
              {unavailable.length === 1
                ? '1 app in this workspace is not installed.'
                : `${unavailable.length} apps in this workspace are not installed.`}
            </ThemedText>
            <Pressable
              onPress={removeUnavailable}
              accessibilityRole="button"
              accessibilityLabel="Remove unavailable apps"
              style={({ pressed }) => [
                styles.button,
                { borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="small">Remove unavailable apps</ThemedText>
            </Pressable>
          </>
        ) : null}

        <ThemedText type="section" style={styles.sectionHeading}>
          DELETE
        </ThemedText>

        {confirmingDelete ? (
          <View style={styles.confirmRow}>
            <Pressable
              onPress={remove}
              accessibilityRole="button"
              accessibilityLabel="Confirm deleting this workspace"
              style={({ pressed }) => [
                styles.button,
                styles.flex,
                { borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="small">Delete permanently</ThemedText>
            </Pressable>
            <Pressable
              onPress={() => setConfirmingDelete(false)}
              accessibilityRole="button"
              accessibilityLabel="Keep this workspace"
              style={({ pressed }) => [
                styles.button,
                styles.flex,
                { borderColor: theme.border },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="small" themeColor="textSecondary">
                Keep
              </ThemedText>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => setConfirmingDelete(true)}
            accessibilityRole="button"
            accessibilityLabel="Delete this workspace"
            style={({ pressed }) => [
              styles.button,
              { borderColor: theme.border },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="small" themeColor="textSecondary">
              Delete workspace
            </ThemedText>
          </Pressable>
        )}
      </ThemedScrollView>

      <Pressable
        onPress={save}
        disabled={!canSave}
        accessibilityRole="button"
        accessibilityLabel="Save changes"
        accessibilityState={{ disabled: !canSave }}
        style={({ pressed }) => [
          styles.submit,
          {
            backgroundColor: canSave ? theme.text : theme.backgroundElement,
            height: 56,
            marginBottom: insets.bottom,
          },
          pressed && canSave && styles.pressed,
        ]}>
        <ThemedText type="smallBold" themeColor={canSave ? 'background' : 'textTertiary'}>
          Save
        </ThemedText>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  sectionHeading: {
    marginTop: Spacing.four,
  },
  input: {
    fontFamily: Fonts.regular,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    minHeight: 52,
  },
  button: {
    minHeight: 48,
    borderRadius: Radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  confirmRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
  note: {
    marginTop: Spacing.two,
  },
  submit: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
