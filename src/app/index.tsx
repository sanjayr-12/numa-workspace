import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppGrid, AppGridItem } from '@/components/app-grid';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WorkspaceSwitcher } from '@/components/workspace-switcher';
import { Spacing } from '@/constants/theme';
import { useApps } from '@/features/apps/apps-provider';
import {
  addListener,
  isDefaultLauncher as readIsDefaultLauncher,
  isNativeAvailable,
  launchApp,
} from '@/features/apps/launcher';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';

export default function WorkspaceHomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const { workspaces, activeWorkspace, setActiveWorkspace, setWorkspaceApps, onboarded } =
    useWorkspaces();
  const { appsByPackage, getIcon, ensureIcons } = useApps();

  const [switcherVisible, setSwitcherVisible] = useState(false);
  const [isDefaultLauncher, setIsDefaultLauncher] = useState(() =>
    readIsDefaultLauncher()
  );

  useEffect(() => {
    if (!onboarded) {
      router.replace('/onboarding');
    }
  }, [onboarded, router]);

  useEffect(() => {
    const subscription = addListener('onDefaultLauncherResult', () => {
      setIsDefaultLauncher(readIsDefaultLauncher());
    });

    return () => subscription.remove();
  }, []);

  // With launchMode="singleTask", pressing Home while already here delivers onNewIntent
  // instead of recreating the activity. Treat that as "return to a clean workspace".
  useEffect(() => {
    const subscription = addListener('onHomePressed', () => {
      setSwitcherVisible(false);
    });

    return () => subscription.remove();
  }, []);

  useFocusEffect(
    useCallback(() => {
      setIsDefaultLauncher(readIsDefaultLauncher());
    }, [])
  );

  const items = useMemo<AppGridItem[]>(() => {
    if (!activeWorkspace) {
      return [];
    }

    return activeWorkspace.appPackages.map((packageName) => {
      const app = appsByPackage.get(packageName);
      return {
        packageName,
        label: app?.label ?? packageName,
        icon: getIcon(packageName),
        unavailable: !app,
      };
    });
  }, [activeWorkspace, appsByPackage, getIcon]);

  useEffect(() => {
    if (!activeWorkspace) {
      return;
    }
    ensureIcons(activeWorkspace.appPackages);
  }, [activeWorkspace, ensureIcons]);

  const handleLaunch = useCallback(
    async (item: AppGridItem) => {
      if (item.unavailable) {
        router.push('/workspace/manage');
        return;
      }

      const app = appsByPackage.get(item.packageName);
      if (!app) {
        router.push('/workspace/manage');
        return;
      }

      const launched = await launchApp(app.packageName, app.activityName);
      if (!launched) {
        router.push('/workspace/manage');
      }
    },
    [appsByPackage, router]
  );

  const handleLongPress = useCallback(
    (item: AppGridItem) => {
      if (!activeWorkspace) {
        return;
      }
      setWorkspaceApps(
        activeWorkspace.id,
        activeWorkspace.appPackages.filter((name) => name !== item.packageName)
      );
    },
    [activeWorkspace, setWorkspaceApps]
  );

  const openPicker = useCallback(() => {
    if (!activeWorkspace) {
      return;
    }
    router.push(`/picker?workspaceId=${activeWorkspace.id}`);
  }, [activeWorkspace, router]);

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => setSwitcherVisible(true)}
          accessibilityRole="button"
          accessibilityLabel={`Current workspace: ${
            activeWorkspace?.name ?? 'none'
          }. Open workspace switcher`}
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.titleButton, pressed && styles.pressed]}>
          <ThemedText type="subtitle" numberOfLines={1}>
            {activeWorkspace?.name ?? 'Workspace'}
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.settingsButton, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textTertiary">
            Settings
          </ThemedText>
        </Pressable>
      </View>

      {isNativeAvailable && !isDefaultLauncher ? (
        <Pressable
          onPress={() => router.push('/onboarding')}
          accessibilityRole="button"
          accessibilityLabel="Set this app as your default home screen"
          style={({ pressed }) => [styles.banner, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textSecondary">
            Set as your home screen
          </ThemedText>
        </Pressable>
      ) : null}

      {!isNativeAvailable ? (
        <View style={styles.banner}>
          <ThemedText type="small" themeColor="textTertiary">
            App list unavailable in Expo Go. Use a development build to see installed apps.
          </ThemedText>
        </View>
      ) : null}

      <View style={styles.grid}>
        <AppGrid
          items={items}
          onPressItem={handleLaunch}
          onLongPressItem={handleLongPress}
          emptyMessage="No apps yet. Tap to add."
          onPressEmpty={openPicker}
        />
      </View>

      <WorkspaceSwitcher
        visible={switcherVisible}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspace?.id ?? null}
        onSelect={(id) => {
          setActiveWorkspace(id);
          setSwitcherVisible(false);
        }}
        onCreate={() => {
          setSwitcherVisible(false);
          router.push('/workspace/new');
        }}
        onManage={() => {
          setSwitcherVisible(false);
          router.push('/settings');
        }}
        onClose={() => setSwitcherVisible(false)}
      />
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
    paddingTop: Spacing.five,
    paddingBottom: Spacing.four,
  },
  titleButton: {
    flexShrink: 1,
  },
  settingsButton: {
    minHeight: 44,
    justifyContent: 'center',
  },
  banner: {
    marginHorizontal: Spacing.four,
    marginBottom: Spacing.three,
    minHeight: 44,
    justifyContent: 'center',
  },
  grid: {
    flex: 1,
  },
  pressed: {
    opacity: 0.55,
  },
});
