import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppGrid, AppGridItem } from '@/components/app-grid';
import { ChallengeGate } from '@/components/challenge-gate';
import { OptionsPanel } from '@/components/options-panel';
import { QuickAction } from '@/components/quick-action';
import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WorkspaceSwitcher } from '@/components/workspace-switcher';
import { Spacing } from '@/constants/theme';
import { useApps } from '@/features/apps/apps-provider';
import {
  addListener,
  getCachedLauncherStatus,
  isNativeAvailable,
  launchApp,
  openCamera,
  openDialer,
  refreshLauncherStatus,
} from '@/features/apps/launcher';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';

export default function WorkspaceHomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useWindowDimensions();

  const { workspaces, activeWorkspace, setActiveWorkspace, setWorkspaceApps, onboarded, settings } =
    useWorkspaces();
  const { appsByPackage, ready } = useApps();

  const [switcherVisible, setSwitcherVisible] = useState(false);
  const [isDefaultLauncher, setIsDefaultLauncher] = useState(
    () => getCachedLauncherStatus().isDefault
  );

  const pagerRef = useRef<ScrollViewInstance>(null);
  const pageRef = useRef(0);

  const pageStyle = useMemo(() => ({ width }), [width]);

  // The workspace list scrolls vertically inside a horizontal pager: the axes are independent,
  // so scrolling the list to its end no longer fights the page gesture.
  const goToOptions = useCallback(() => {
    pageRef.current = 1;
    pagerRef.current?.scrollTo({ x: width, animated: true });
  }, [width]);

  const goToWorkspace = useCallback(() => {
    pageRef.current = 0;
    pagerRef.current?.scrollTo({ x: 0, animated: true });
  }, []);

  useEffect(() => {
    if (!onboarded) {
      router.replace('/onboarding');
    }
  }, [onboarded, router]);

  const syncStatus = useCallback(() => {
    void refreshLauncherStatus().then((status) => setIsDefaultLauncher(status.isDefault));
  }, []);

  useEffect(() => {
    const subscription = addListener('onDefaultLauncherResult', syncStatus);
    return () => subscription.remove();
  }, [syncStatus]);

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
      // Refresh after the first frame: the call crosses the bridge, and the banner already has a
      // cached value to render, so it must not stall the screen becoming visible.
      const frame = requestAnimationFrame(syncStatus);

      // Reset on focus, never on blur. Blur fires in the same commit that pushes the next screen,
      // before that screen has painted — so scrolling there burned a frame showing the workspace.
      if (pageRef.current !== 0) {
        pageRef.current = 0;
        pagerRef.current?.scrollTo({ x: 0, animated: false });
      }

      return () => cancelAnimationFrame(frame);
    }, [syncStatus])
  );

  const items = useMemo<AppGridItem[]>(() => {
    if (!activeWorkspace) {
      return [];
    }
    return activeWorkspace.appPackages.map((packageName) => {
      const app = appsByPackage.get(packageName);
      // Before the list resolves, render no text at all: showing the package name here is what
      // made `com.whatsapp` flash before "WhatsApp".
      const label = app ? app.label : ready ? packageName : null;
      return {
        packageName,
        label,
        unavailable: ready && !app,
      };
    });
  }, [activeWorkspace, appsByPackage, ready]);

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
    router.push('/settings');
  }, [router]);

  const openSwitcher = useCallback(() => setSwitcherVisible(true), []);
  const closeSwitcher = useCallback(() => setSwitcherVisible(false), []);

  const handleSelectWorkspace = useCallback(
    (id: string) => {
      setActiveWorkspace(id);
      setSwitcherVisible(false);
    },
    [setActiveWorkspace]
  );

  const handleCreateWorkspace = useCallback(() => {
    setSwitcherVisible(false);
    router.push('/workspace/new');
  }, [router]);

  const handleManageWorkspace = useCallback(() => {
    setSwitcherVisible(false);
    router.push('/settings');
  }, [router]);

  const handlePageSettled = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      pageRef.current = Math.round(event.nativeEvent.contentOffset.x / width);
    },
    [width]
  );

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
        onMomentumScrollEnd={handlePageSettled}
        style={styles.pager}>
        <View style={pageStyle}>
          <Screen>
            <ScreenHeader
              title={activeWorkspace?.name ?? 'Workspace'}
              onPressTitle={openSwitcher}
              titleAccessibilityLabel={`Current workspace: ${
                activeWorkspace?.name ?? 'none'
              }. Open workspace switcher`}
              actionLabel="Options"
              onAction={goToOptions}
              actionAccessibilityLabel="Open options"
            />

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
              <QuickAction label="Phone" accessibilityLabel="Open the phone" onPress={openDialer} />
              <QuickAction
                label="Camera"
                accessibilityLabel="Open the camera"
                onPress={openCamera}
              />
            </View>
          </Screen>
        </View>

        <View style={pageStyle}>
          <OptionsPanel
            onAddApps={openPicker}
            onOpenSettings={openSettings}
            onCreateWorkspace={goToWorkspace}
            onClose={goToWorkspace}
          />
        </View>
      </ScrollView>

      {switcherVisible ? (
        <WorkspaceSwitcher
          visible
          workspaces={workspaces}
          activeWorkspaceId={activeWorkspace?.id ?? null}
          onSelect={handleSelectWorkspace}
          onCreate={handleCreateWorkspace}
          onManage={handleManageWorkspace}
          onClose={closeSwitcher}
        />
      ) : null}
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
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  pressed: {
    opacity: 0.55,
  },
});
