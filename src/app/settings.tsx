import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChallengeModal } from '@/components/challenge-modal';
import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import {
  addListener,
  getCachedLauncherStatus,
  openHomeSettings,
  refreshLauncherStatus,
  requestDefaultLauncher,
} from '@/features/apps/launcher';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';
import { useTheme } from '@/hooks/use-theme';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useTheme();

  const { settings, toggleIcons, toggleGreyscale, toggleDisableFriction, toggleNowPlaying } =
    useWorkspaces();

  // Seeded from the cached status so the section paints immediately, then refreshed after the
  // first frame: resolving the HOME intent must not block the push transition.
  const [isDefault, setIsDefault] = useState(() => getCachedLauncherStatus().isDefault);
  const [isStale, setIsStale] = useState(() => getCachedLauncherStatus().isStale);
  const [disableFrictionVisible, setDisableFrictionVisible] = useState(false);

  const handleDisableFrictionChange = useCallback(
    (value: boolean) => {
      if (!value) {
        toggleDisableFriction();
        return;
      }
      setDisableFrictionVisible(true);
    },
    [toggleDisableFriction]
  );

  const handleDisableFrictionSolved = useCallback(() => {
    toggleDisableFriction();
    setDisableFrictionVisible(false);
  }, [toggleDisableFriction]);

  const handleDisableFrictionClose = useCallback(() => {
    setDisableFrictionVisible(false);
  }, []);

  const readStatus = useCallback(() => {
    void refreshLauncherStatus().then((status) => {
      setIsDefault(status.isDefault);
      setIsStale(status.isStale);
    });
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(readStatus);
    const subscription = addListener('onDefaultLauncherResult', readStatus);

    return () => {
      cancelAnimationFrame(frame);
      subscription.remove();
    };
  }, [readStatus]);

  return (
    <Screen>
      <ScreenHeader title="Settings" actionLabel="Done" onAction={() => router.back()} />

      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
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
                void openHomeSettings();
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

        {Platform.OS === 'android' && Number(Platform.Version) >= 26 ? (
          <View style={styles.switchRow}>
            <View style={styles.switchLabel}>
              <ThemedText type="small">Music waves</ThemedText>
              <ThemedText type="small" themeColor="textTertiary">
                Shows a quiet wave while music plays. Off saves battery.
              </ThemedText>
            </View>
            <Switch
              value={settings.nowPlaying}
              onValueChange={toggleNowPlaying}
              accessibilityLabel="Music waves"
            />
          </View>
        ) : null}

        <ThemedText type="small" themeColor="textTertiary" style={styles.sectionHeading}>
          ALL APPS
        </ThemedText>

        <View style={styles.switchRow}>
          <View style={styles.switchLabel}>
            <ThemedText type="small">Disable friction</ThemedText>
            <ThemedText type="small" themeColor="textTertiary">
              Open All Apps directly. Turning this on requires the math question.
            </ThemedText>
          </View>
          <Switch
            value={settings.disableFriction}
            onValueChange={handleDisableFrictionChange}
            accessibilityLabel="Disable friction"
          />
        </View>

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
          Everything stays on this device. Workspaces and settings are stored locally, and nothing
          is transmitted anywhere.
        </ThemedText>
      </ThemedScrollView>

      {disableFrictionVisible ? (
        <ChallengeModal
          onSolved={handleDisableFrictionSolved}
          onClose={handleDisableFrictionClose}
        />
      ) : null}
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
