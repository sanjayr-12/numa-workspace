import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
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
import { useTheme } from '@/hooks/use-theme';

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
  const theme = useTheme();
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
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.paragraph}>
          Numa Space shows only the apps you choose. Everything else stays on your phone, exactly
          where it is.
        </ThemedText>

        <View style={styles.section}>
          <ThemedText type="smallBold">How Home works</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.paragraph}>
            Apps on Home are one tap away. A workspace is a folder of apps on Home; tap it to open
            its apps. Swipe left for All apps, or swipe up to search. Phone and Camera stay at the
            bottom.
          </ThemedText>
        </View>

        <View style={styles.section}>
          <ThemedText type="smallBold">What this app will not do</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.paragraph}>
            It does not request any permissions. It cannot block, monitor, or see inside other apps.
            It never interferes with banking or UPI applications such as Google Pay, PhonePe, or
            Paytm.
          </ThemedText>
        </View>

        <View style={styles.section}>
          <ThemedText type="smallBold">Make it your home screen</ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.paragraph}>
            {status === 'default'
              ? 'This app is your default home screen. Pressing Home returns here.'
              : status === 'stale'
                ? 'Android still lists this app as your home screen, but Home does not open it. Re-select it in Home settings to fix that.'
                : 'Set this app as your default home screen so pressing Home returns to Numa Space and this Home screen.'}
          </ThemedText>

          {status === 'default' ? null : (
            <Pressable
              onPress={status === 'stale' ? openHomeSettings : requestRole}
              accessibilityRole="button"
              accessibilityLabel={
                status === 'stale' ? 'Open Home settings' : 'Set as default home screen'
              }
              style={({ pressed }) => [
                styles.primaryButton,
                { backgroundColor: theme.accent },
                pressed && styles.pressed,
              ]}>
              <ThemedText type="smallBold" themeColor="onAccent">
                {status === 'stale' ? 'Open Home settings' : 'Set as default'}
              </ThemedText>
            </Pressable>
          )}

          <Pressable
            onPress={openHomeSettings}
            accessibilityRole="button"
            accessibilityLabel="Open Home settings"
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary">
              Open Home settings
            </ThemedText>
          </Pressable>
        </View>
      </ThemedScrollView>

      <Pressable
        onPress={finish}
        accessibilityRole="button"
        accessibilityLabel={status === 'default' ? 'Continue' : 'Skip for now'}
        style={({ pressed }) => [
          styles.footer,
          {
            borderTopColor: theme.border,
            height: 56,
            marginBottom: insets.bottom,
          },
          pressed && styles.pressed,
        ]}>
        <ThemedText type="small" themeColor="textSecondary">
          {status === 'default' ? 'Continue' : 'Skip for now'}
        </ThemedText>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  paragraph: {
    marginTop: Spacing.two,
  },
  section: {
    marginTop: Spacing.three,
  },
  primaryButton: {
    marginTop: Spacing.three,
    minHeight: 48,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  secondaryButton: {
    marginTop: Spacing.two,
    minHeight: 44,
    justifyContent: 'center',
  },
  footer: {
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pressed: {
    opacity: 0.55,
  },
});
