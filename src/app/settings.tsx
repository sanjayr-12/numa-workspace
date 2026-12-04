import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radii, Spacing } from '@/constants/theme';
import {
  addListener,
  isDefaultLauncher,
  isDefaultLauncherStale,
  openHomeSettings,
  requestDefaultLauncher,
} from '@/features/apps/launcher';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';
import { useTheme } from '@/hooks/use-theme';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useTheme();

  const { settings, toggleIcons, toggleGreyscale, activeWorkspace } = useWorkspaces();
  const [isDefault, setIsDefault] = useState(() => isDefaultLauncher());
  const [isStale, setIsStale] = useState(() => isDefaultLauncherStale());

  const readStatus = useCallback(() => {
    setIsDefault(isDefaultLauncher());
    setIsStale(isDefaultLauncherStale());
  }, []);

  useEffect(() => {
    const subscription = addListener('onDefaultLauncherResult', readStatus);
    return () => subscription.remove();
  }, [readStatus]);

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top + Spacing.three }]}>
      <View style={styles.header}>
        <ThemedText type="subtitle">Settings</ThemedText>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close settings"
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            Done
          </ThemedText>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}
        showsVerticalScrollIndicator={false}>
        <ThemedText type="small" themeColor="textTertiary" style={styles.sectionHeading}>
          HOME SCREEN
        </ThemedText>

        <ThemedText type="small" themeColor="textSecondary">
          {isDefault
            ? 'This app is your default home screen.'
            : isStale
              ? 'Android lists this app as your home screen, but Home does not open it. Re-select it in Home settings.'
              : 'This app is not your default home screen.'}
        </ThemedText>

        {isDefault ? null : (
          <Pressable
            onPress={() => {
              if (isStale) {
                openHomeSettings();
              } else {
                requestDefaultLauncher().then(readStatus);
              }
            }}
            accessibilityRole="button"
            accessibilityLabel={isStale ? 'Open Home settings' : 'Set as default home screen'}
            style={({ pressed }) => [
              styles.button,
              { borderColor: theme.border },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="small">
              {isStale ? 'Open Home settings' : 'Set as default'}
            </ThemedText>
          </Pressable>
        )}

        <ThemedText type="small" themeColor="textTertiary" style={styles.sectionHeading}>
          APPEARANCE
        </ThemedText>

        <View style={styles.switchRow}>
          <View style={styles.switchLabel}>
            <ThemedText type="small">Show app icons</ThemedText>
            <ThemedText type="small" themeColor="textTertiary">
              App names only by default. Icons cost a little load time per app.
            </ThemedText>
          </View>
          <Switch
            value={settings.showIcons}
            onValueChange={toggleIcons}
            accessibilityLabel="Show app icons"
          />
        </View>

        {settings.showIcons ? (
          <View style={styles.switchRow}>
            <View style={styles.switchLabel}>
              <ThemedText type="small">Greyscale icons</ThemedText>
              <ThemedText type="small" themeColor="textTertiary">
                Desaturates app icons to reduce visual pull.
              </ThemedText>
            </View>
            <Switch
              value={settings.greyscaleIcons}
              onValueChange={toggleGreyscale}
              accessibilityLabel="Greyscale icons"
            />
          </View>
        ) : null}

        <ThemedText type="small" themeColor="textTertiary" style={styles.sectionHeading}>
          WORKSPACES
        </ThemedText>

        <Pressable
          onPress={() => router.push('/workspace/new')}
          accessibilityRole="button"
          accessibilityLabel="Create a new workspace"
          style={({ pressed }) => [
            styles.button,
            { borderColor: theme.border },
            pressed && styles.pressed,
          ]}>
          <ThemedText type="small">New workspace</ThemedText>
        </Pressable>

        {activeWorkspace ? (
          <Pressable
            onPress={() =>
              router.push(`/workspace/manage?workspaceId=${activeWorkspace.id}`)
            }
            accessibilityRole="button"
            accessibilityLabel={`Edit ${activeWorkspace.name}`}
            style={({ pressed }) => [
              styles.button,
              { borderColor: theme.border },
              pressed && styles.pressed,
            ]}>
            <ThemedText type="small">Edit {activeWorkspace.name}</ThemedText>
          </Pressable>
        ) : null}

        <ThemedText type="small" themeColor="textTertiary" style={styles.sectionHeading}>
          LEAVE WORKSPACE
        </ThemedText>

        <ThemedText type="small" themeColor="textSecondary">
          Open Android&apos;s Home settings to choose a different home screen. Your workspaces stay
          saved and come back if you return to this app.
        </ThemedText>

        <Pressable
          onPress={openHomeSettings}
          accessibilityRole="button"
          accessibilityLabel="Change home screen in Android settings"
          style={({ pressed }) => [
            styles.button,
            { borderColor: theme.border },
            pressed && styles.pressed,
          ]}>
          <ThemedText type="small">Change home screen</ThemedText>
        </Pressable>

        <ThemedText type="small" themeColor="textTertiary" style={styles.sectionHeading}>
          PRIVACY
        </ThemedText>

        <ThemedText type="small" themeColor="textSecondary">
          Everything stays on this device. Workspaces and settings are stored locally, and nothing is
          transmitted anywhere.
        </ThemedText>
      </ScrollView>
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
    paddingBottom: Spacing.four,
  },
  closeButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  sectionHeading: {
    marginTop: Spacing.four,
    letterSpacing: 1,
  },
  button: {
    minHeight: 48,
    borderRadius: Radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 56,
  },
  switchLabel: {
    flex: 1,
    gap: Spacing.half,
  },
  pressed: {
    opacity: 0.55,
  },
});
