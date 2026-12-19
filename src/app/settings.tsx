import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChallengeModal } from '@/components/challenge-modal';
import { Screen, ScreenHeader } from '@/components/screen';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import {
  addListener,
  getCachedLauncherStatus,
  openHomeSettings,
  refreshLauncherStatus,
  requestDefaultLauncher,
} from '@/features/apps/launcher';
import { getAppVersion } from '@/features/updates/app-version';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const appVersion = getAppVersion();

  const { settings, toggleIcons, toggleGreyscale, toggleDisableFriction } = useWorkspaces();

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

  const homeStatus = isDefault
    ? 'This app is your default home screen.'
    : isStale
      ? 'Android lists this app as your home screen, but Home does not open it. Re-select it in Home settings.'
      : 'This app is not your default home screen.';

  const handleHomeAction = useCallback(() => {
    if (isStale) {
      void openHomeSettings();
    } else {
      requestDefaultLauncher().then(readStatus);
    }
  }, [isStale, readStatus]);

  return (
    <Screen>
      <ScreenHeader title="Settings" actionLabel="Done" onAction={() => router.back()} />

      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <SettingsSection title="HOME SCREEN">
          <SettingsRow label="Home screen" description={homeStatus} divider={!isDefault} />
          {isDefault ? null : (
            <SettingsRow
              label={isStale ? 'Open Home settings' : 'Set as default'}
              onPress={handleHomeAction}
              accessibilityLabel={isStale ? 'Open Home settings' : 'Set as default home screen'}
            />
          )}
        </SettingsSection>

        <SettingsSection title="APPEARANCE">
          <SettingsRow
            label="Show app icons"
            description="App names only by default. Icons cost a little load time per app."
            trailing={
              <Switch
                value={settings.showIcons}
                onValueChange={toggleIcons}
                accessibilityLabel="Show app icons"
              />
            }
            divider={settings.showIcons}
          />
          {settings.showIcons ? (
            <SettingsRow
              label="Greyscale icons"
              description="Desaturates app icons to reduce visual pull."
              trailing={
                <Switch
                  value={settings.greyscaleIcons}
                  onValueChange={toggleGreyscale}
                  accessibilityLabel="Greyscale icons"
                />
              }
            />
          ) : null}
        </SettingsSection>

        <SettingsSection title="ALL APPS">
          <SettingsRow
            label="Disable friction"
            description="Open All Apps directly. Turning this on requires the math question."
            trailing={
              <Switch
                value={settings.disableFriction}
                onValueChange={handleDisableFrictionChange}
                accessibilityLabel="Disable friction"
              />
            }
          />
        </SettingsSection>

        <SettingsSection title="LEAVE WORKSPACE">
          <SettingsRow
            label="Change home screen"
            description="Choose a different home screen in Android settings. Your workspaces stay saved and come back if you return to this app."
            onPress={openHomeSettings}
            accessibilityLabel="Change home screen in Android settings"
          />
        </SettingsSection>

        <SettingsSection title="PRIVACY">
          <SettingsRow
            label="On-device only"
            description="Everything stays on this device. Workspaces and settings are stored locally, and nothing is transmitted anywhere."
          />
        </SettingsSection>

        <SettingsSection title="ABOUT">
          <SettingsRow
            label="Version"
            trailing={
              <ThemedText type="small" themeColor="textSecondary">
                {appVersion}
              </ThemedText>
            }
            accessibilityLabel={`App version ${appVersion}`}
          />
        </SettingsSection>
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
    gap: Spacing.four,
  },
});
