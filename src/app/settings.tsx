import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { backOrHome } from '@/features/preview/navigation';
import { ChallengeModal } from '@/features/challenge/components/challenge-modal';
import { ReleaseNotesModal } from '@/components/release-notes-modal';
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
import { isDemoMode } from '@/features/preview/environment';
import { ThemePicker } from '@/features/workspaces/components/theme-picker';
import { getAppVersion } from '@/features/updates/app-version';
import { getReleaseNotes } from '@/features/updates/release-notes';
import {
  useWorkspaceActions,
  useWorkspaceSettings,
} from '@/features/workspaces/workspace-provider';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const appVersion = getAppVersion();
  const releaseNotes = getReleaseNotes(appVersion);

  const settings = useWorkspaceSettings();
  const { toggleIcons, toggleGreyscale, toggleIconStyle, toggleDisableFriction } =
    useWorkspaceActions();

  // Seeded from the cached status so the section paints immediately, then refreshed after the
  // first frame: resolving the HOME intent must not block the push transition.
  const [isDefault, setIsDefault] = useState(() => getCachedLauncherStatus().isDefault);
  const [isStale, setIsStale] = useState(() => getCachedLauncherStatus().isStale);
  const [frictionPromptVisible, setFrictionPromptVisible] = useState(false);
  const [changelogVisible, setChangelogVisible] = useState(false);

  const handleEnableFrictionChange = useCallback(
    (enabled: boolean) => {
      if (enabled) {
        toggleDisableFriction();
        return;
      }
      setFrictionPromptVisible(true);
    },
    [toggleDisableFriction]
  );

  const handleFrictionPromptSolved = useCallback(() => {
    toggleDisableFriction();
    setFrictionPromptVisible(false);
  }, [toggleDisableFriction]);

  const handleFrictionPromptClose = useCallback(() => {
    setFrictionPromptVisible(false);
  }, []);

  const handleOpenChangelog = useCallback(() => {
    setChangelogVisible(true);
  }, []);

  const handleCloseChangelog = useCallback(() => {
    setChangelogVisible(false);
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

  const homeStatus = isDemoMode
    ? isDefault
      ? 'Default in this preview only.'
      : 'Try the default Home experience in this preview.'
    : isDefault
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
      <ScreenHeader title="Settings" actionLabel="Done" onAction={() => backOrHome(router)} />

      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <SettingsSection title="HOME SCREEN">
          <SettingsRow label="Home screen" description={homeStatus} divider={!isDefault} />
          {isDefault ? null : (
            <SettingsRow
              label={
                isDemoMode ? 'Simulate default' : isStale ? 'Open Home settings' : 'Set as default'
              }
              onPress={handleHomeAction}
              accessibilityLabel={
                isDemoMode
                  ? 'Simulate default'
                  : isStale
                    ? 'Open Home settings'
                    : 'Set as default home screen'
              }
            />
          )}
        </SettingsSection>

        <View style={styles.themes}>
          <ThemedText type="section">Theme</ThemedText>
          <ThemePicker />
        </View>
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
            divider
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
              divider
            />
          ) : null}
          <SettingsRow
            label="Accent workspace icons"
            description="Use the theme accent instead of monochrome workspace glyphs."
            trailing={
              <Switch
                value={settings.iconStyle === 'accent'}
                onValueChange={toggleIconStyle}
                accessibilityLabel="Accent workspace icons"
              />
            }
          />
        </SettingsSection>

        <SettingsSection title="ALL APPS">
          <SettingsRow
            label="Enable friction"
            description="Ask the math question before opening All Apps. Turning it off requires solving the question."
            trailing={
              <Switch
                value={!settings.disableFriction}
                onValueChange={handleEnableFrictionChange}
                accessibilityLabel="Enable friction switch"
              />
            }
          />
        </SettingsSection>

        <SettingsSection title="CHANGE HOME SCREEN">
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
            divider={releaseNotes != null}
          />
          {releaseNotes ? (
            <SettingsRow
              label="View changelog"
              description={`Release notes for version ${appVersion}.`}
              onPress={handleOpenChangelog}
              accessibilityLabel={`View changelog for version ${appVersion}`}
              accessibilityHint="Opens the release notes for this version"
            />
          ) : null}
        </SettingsSection>
      </ThemedScrollView>

      {frictionPromptVisible ? (
        <ChallengeModal onSolved={handleFrictionPromptSolved} onClose={handleFrictionPromptClose} />
      ) : null}

      {changelogVisible && releaseNotes ? (
        <ReleaseNotesModal note={releaseNotes} onClose={handleCloseChangelog} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  themes: { gap: Spacing.two },
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
});
