import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { Screen, ScreenHeader } from '@/components/screen';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import {
  addListener,
  getCachedLauncherStatus,
  openHomeSettings as openSystemHomeSettings,
  refreshLauncherStatus,
  requestDefaultLauncher,
} from '@/features/apps/launcher';
import { isDemoMode } from '@/features/demo/demo';
import {
  useWorkspaceActions,
  useWorkspaceBootstrap,
} from '@/features/workspaces/workspace-provider';

type LauncherStatus = 'default' | 'not-default' | 'stale';

function toStatus(isDefault: boolean, isStale: boolean): LauncherStatus {
  if (isDefault) {
    return 'default';
  }
  return isStale ? 'stale' : 'not-default';
}

function readCachedStatus(): LauncherStatus {
  const { isDefault, isStale } = getCachedLauncherStatus();
  return toStatus(isDefault, isStale);
}

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ replay?: string }>();
  const { completeOnboarding } = useWorkspaceActions();
  const { setupComplete } = useWorkspaceBootstrap();
  const replaying = isDemoMode && params.replay === '1';

  const [status, setStatus] = useState<LauncherStatus>(readCachedStatus);

  const syncStatus = useCallback(() => {
    // Deferred past the first frame so the bridge call cannot delay the screen appearing.
    void refreshLauncherStatus().then((result) =>
      setStatus(toStatus(result.isDefault, result.isStale))
    );
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(syncStatus);
    const subscription = addListener('onDefaultLauncherResult', syncStatus);

    return () => {
      cancelAnimationFrame(frame);
      subscription.remove();
    };
  }, [syncStatus]);

  const finish = useCallback(() => {
    completeOnboarding();
    if (setupComplete && !replaying) {
      router.replace('/');
      return;
    }
    router.replace({ pathname: '/starter', params: replaying ? { replay: '1' } : {} });
  }, [completeOnboarding, replaying, router, setupComplete]);

  const requestRole = useCallback(async () => {
    await requestDefaultLauncher();
    syncStatus();
  }, [syncStatus]);

  const openHomeSettings = useCallback(() => {
    void openSystemHomeSettings();
  }, []);

  return (
    <Screen>
      <ScreenHeader title="Welcome" />
      <ThemedScrollView
        scrollbarInsetBottom={Spacing.two}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.four }]}>
        <ThemedText type="small" themeColor="textSecondary">
          Just the apps you choose, right on Home.
        </ThemedText>

        <SettingsSection title="How Home works">
          <SettingsRow
            label="Apps & workspaces"
            description="Tap an app to open it. A workspace is a folder of apps on Home."
            divider
          />
          <SettingsRow
            label="Swipe left or up"
            description="Swipe left for All apps, or swipe up to search."
            divider
          />
          <SettingsRow label="Phone & Camera" description="Stay at the bottom of Home." />
        </SettingsSection>

        <SettingsSection title="Private & safe">
          <SettingsRow
            label="No permission prompts"
            description="Nothing to approve. Numa Space only shows the apps you choose."
            divider
          />
          <SettingsRow
            label="Safe with UPI & banking"
            description="Can't block, monitor, or see inside other apps."
          />
        </SettingsSection>

        <SettingsSection title="Home screen">
          {status === 'default' ? (
            <SettingsRow
              label="Default home screen"
              description="Pressing Home returns here."
              onPress={openHomeSettings}
              accessibilityLabel="Open Home settings"
            />
          ) : status === 'stale' ? (
            <SettingsRow
              label="Fix home screen"
              description="Android lists Numa Space as Home, but it is not opening."
              onPress={openHomeSettings}
              accessibilityLabel="Open Home settings"
            />
          ) : (
            <>
              <SettingsRow
                label="Set as default"
                description="Press Home to come back here."
                onPress={requestRole}
                accessibilityLabel="Set as default home screen"
                divider
              />
              <SettingsRow
                label="Open Home settings"
                onPress={openHomeSettings}
                accessibilityLabel="Open Home settings"
              />
            </>
          )}
        </SettingsSection>
      </ThemedScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
        <PrimaryButton label="Continue" onPress={finish} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  footer: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
});
