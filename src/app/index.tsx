import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppGrid, AppGridItem } from '@/components/app-grid';
import { ChallengeGate } from '@/components/challenge-gate';
import { OptionsPanel } from '@/components/options-panel';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WorkspaceSwitcher } from '@/components/workspace-switcher';
import { Radii, Spacing } from '@/constants/theme';
import { useApps } from '@/features/apps/apps-provider';
import {
  addListener,
  isDefaultLauncher as readIsDefaultLauncher,
  isNativeAvailable,
  launchApp,
  openDialer,
} from '@/features/apps/launcher';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';
import { useTheme } from '@/hooks/use-theme';

export default function WorkspaceHomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useTheme();
  const { width } = useWindowDimensions();

  const {
    workspaces,
    activeWorkspace,
    setActiveWorkspace,
    setWorkspaceApps,
    onboarded,
    settings,
  } = useWorkspaces();
  const { appsByPackage } = useApps();

  const [switcherVisible, setSwitcherVisible] = useState(false);
  const [isDefaultLauncher, setIsDefaultLauncher] = useState(() => readIsDefaultLauncher());

  const pagerRef = useRef<ScrollViewInstance>(null);

  // The workspace list scrolls vertically inside a horizontal pager: the axes are independent,
  // so scrolling the list to its end no longer fights the page gesture.
  const goToOptions = useCallback(() => {
    pagerRef.current?.scrollTo({ x: width, animated: true });
  }, [width]);

  const goToWorkspace = useCallback(() => {
    pagerRef.current?.scrollTo({ x: 0, animated: true });
  }, []);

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
      goToWorkspace();
    });
    return () => subscription.remove();
  }, [goToWorkspace]);

  useFocusEffect(
    useCallback(() => {
      setIsDefaultLauncher(readIsDefaultLauncher());
      goToWorkspace();
    }, [goToWorkspace])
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
        unavailable: !app,
      };
    });
  }, [activeWorkspace, appsByPackage]);

  const handleLaunch = useCallback(
    async (item: AppGridItem) => {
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

  const enterAllApps = useCallback(() => {
    router.push('/all-apps');
  }, [router]);

  const openSettings = useCallback(() => {
    goToWorkspace();
    router.push('/settings');
  }, [goToWorkspace, router]);

  const gate = useMemo(() => <ChallengeGate onSolved={enterAllApps} />, [enterAllApps]);

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        decelerationRate="fast"
        style={styles.pager}>
        <View style={{ width }}>
          <View style={[styles.page, { paddingTop: insets.top }]}>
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
                onPress={goToOptions}
                accessibilityRole="button"
                accessibilityLabel="Open options"
                hitSlop={Spacing.two}
                style={({ pressed }) => [styles.headerAction, pressed && styles.pressed]}>
                <ThemedText type="small" themeColor="textTertiary">
                  Options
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
                  App list unavailable in Expo Go. Use a development build.
                </ThemedText>
              </View>
            ) : null}

            <View style={styles.list}>
              <AppGrid
                items={items}
                showIcons={settings.showIcons}
                onPressItem={handleLaunch}
                onLongPressItem={handleLongPress}
                emptyMessage="No apps yet. Tap to add."
                onPressEmpty={openPicker}
                footer={gate}
              />
            </View>

            <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
              <Pressable
                onPress={() => openDialer()}
                accessibilityRole="button"
                accessibilityLabel="Open the phone"
                style={({ pressed }) => [
                  styles.callButton,
                  { backgroundColor: theme.backgroundElement },
                  pressed && styles.pressed,
                ]}>
                <ThemedText type="small">Phone</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>

        <View style={{ width }}>
          <OptionsPanel
            onOpenSettings={openSettings}
            onCreateWorkspace={goToWorkspace}
            onClose={goToWorkspace}
          />
        </View>
      </ScrollView>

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
  pager: {
    flex: 1,
  },
  page: {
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
  headerAction: {
    minHeight: 44,
    justifyContent: 'center',
  },
  banner: {
    marginHorizontal: Spacing.four,
    marginBottom: Spacing.three,
    minHeight: 44,
    justifyContent: 'center',
  },
  list: {
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  callButton: {
    minHeight: 48,
    minWidth: 96,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  pressed: {
    opacity: 0.55,
  },
});
