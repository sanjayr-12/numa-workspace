import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radii, Spacing } from '@/constants/theme';
import { useApps } from '@/features/apps/apps-provider';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';
import { useTheme } from '@/hooks/use-theme';

export default function ManageWorkspaceScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useTheme();

  const params = useLocalSearchParams<{ workspaceId?: string }>();
  const { workspaces, activeWorkspace, renameWorkspace, deleteWorkspace, setWorkspaceApps } =
    useWorkspaces();
  const { appsByPackage } = useApps();

  const workspace =
    workspaces.find((candidate) => candidate.id === params.workspaceId) ?? activeWorkspace;

  const [name, setName] = useState(workspace?.name ?? '');
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const unavailable = useMemo(() => {
    if (!workspace) {
      return [];
    }
    return workspace.appPackages.filter((packageName) => !appsByPackage.has(packageName));
  }, [workspace, appsByPackage]);

  if (!workspace) {
    return (
      <ThemedView style={[styles.container, { paddingTop: insets.top + Spacing.three }]}>
        <View style={styles.content}>
          <ThemedText type="small" themeColor="textTertiary">
            This workspace no longer exists.
          </ThemedText>
        </View>
      </ThemedView>
    );
  }

  const canSave = name.trim().length > 0 && name.trim() !== workspace.name;

  const save = () => {
    if (canSave) {
      renameWorkspace(workspace.id, name);
    }
    router.back();
  };

  const removeUnavailable = () => {
    const known = new Set(appsByPackage.keys());
    setWorkspaceApps(
      workspace.id,
      workspace.appPackages.filter((packageName) => known.has(packageName))
    );
  };

  const remove = () => {
    deleteWorkspace(workspace.id);
    router.back();
  };

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top + Spacing.three }]}>
      <View style={styles.header}>
        <ThemedText type="subtitle" numberOfLines={1} style={styles.title}>
          Edit workspace
        </ThemedText>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            Cancel
          </ThemedText>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <ThemedText type="small" themeColor="textTertiary" style={styles.sectionHeading}>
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

        <ThemedText type="small" themeColor="textTertiary" style={styles.sectionHeading}>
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
            <ThemedText type="small" themeColor="textTertiary" style={styles.note}>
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

        <ThemedText type="small" themeColor="textTertiary" style={styles.sectionHeading}>
          DELETE
        </ThemedText>

        {confirmingDelete ? (
          <View style={styles.confirmRow}>
            <Pressable
              onPress={remove}
              accessibilityRole="button"
              accessibilityLabel="Confirm deleting this workspace"
              style={({ pressed }) => [styles.button, styles.flex, pressed && styles.pressed]}>
              <ThemedText type="small">Delete permanently</ThemedText>
            </Pressable>
            <Pressable
              onPress={() => setConfirmingDelete(false)}
              accessibilityRole="button"
              accessibilityLabel="Keep this workspace"
              style={({ pressed }) => [styles.button, styles.flex, pressed && styles.pressed]}>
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
      </ScrollView>

      <Pressable
        onPress={save}
        disabled={!canSave}
        accessibilityRole="button"
        accessibilityLabel="Save changes"
        accessibilityState={{ disabled: !canSave }}
        style={({ pressed }) => [
          styles.submit,
          {
            backgroundColor: canSave ? theme.accent : theme.backgroundElement,
            paddingBottom: insets.bottom + Spacing.three,
          },
          pressed && canSave && styles.pressed,
        ]}>
        <ThemedText
          type="smallBold"
          themeColor={canSave ? 'text' : 'textTertiary'}
          style={canSave ? styles.submitLabel : undefined}>
          Save
        </ThemedText>
      </Pressable>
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
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
  },
  title: {
    flexShrink: 1,
  },
  action: {
    minHeight: 44,
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
    gap: Spacing.two,
  },
  sectionHeading: {
    marginTop: Spacing.four,
    letterSpacing: 1,
  },
  input: {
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
    minHeight: 56,
    paddingTop: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitLabel: {
    color: '#FFFFFF',
  },
  pressed: {
    opacity: 0.55,
  },
});
