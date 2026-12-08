import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  Keyboard,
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

import { AllAppsPanel, type AllAppsItem } from '@/components/all-apps-panel';
import { AppGrid, type AppGridItem } from '@/components/app-grid';
import { ChallengeGate } from '@/components/challenge-gate';
import { QuickAction } from '@/components/quick-action';
import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WorkspaceGrid, type WorkspaceTileItem } from '@/components/workspace-grid';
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

  const { homeApps, workspaces, setHomeApps, onboarded, settings } = useWorkspaces();
  const { apps, appsByPackage, ready } = useApps();

  const [isDefaultLauncher, setIsDefaultLauncher] = useState(
    () => getCachedLauncherStatus().isDefault
  );
  const [allAppsUnlocked, setAllAppsUnlocked] = useState(false);
  const [gateResetKey, setGateResetKey] = useState(0);

  const pagerRef = useRef<ScrollViewInstance>(null);
  const pageRef = useRef(0);

  const pageStyle = useMemo(() => ({ width }), [width]);

  const resetGate = useCallback(() => {
    setAllAppsUnlocked(false);
    setGateResetKey((current) => current + 1);
  }, []);

  const goToWorkspace = useCallback(
    (animated = true) => {
      Keyboard.dismiss();
      const wasOnGatePage = pageRef.current !== 0;
      pageRef.current = 0;
      pagerRef.current?.scrollTo({ x: 0, animated });
      if (wasOnGatePage) {
        resetGate();
      }
    },
    [resetGate]
  );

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
      goToWorkspace();
    });
    return () => subscription.remove();
  }, [goToWorkspace]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' && pageRef.current !== 0) {
        goToWorkspace(false);
      }
    });
    return () => subscription.remove();
  }, [goToWorkspace]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pageRef.current !== 0) {
        goToWorkspace(true);
        return true;
      }
      return false;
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
        goToWorkspace(false);
      }

      return () => cancelAnimationFrame(frame);
    }, [goToWorkspace, syncStatus])
  );

  const workspaceTiles = useMemo<WorkspaceTileItem[]>(
    () =>
      workspaces.map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        icon: workspace.icon,
        appCount: workspace.appPackages.length,
      })),
    [workspaces]
  );

  const homeItems = useMemo<AppGridItem[]>(
    () =>
      homeApps.map((packageName) => {
        const app = appsByPackage.get(packageName);
        // Before the list resolves, render no text at all: showing the package name here is what
        // made `com.whatsapp` flash before "WhatsApp".
        const label = app ? app.label : ready ? packageName : null;
        return {
          packageName,
          label,
          unavailable: ready && !app,
        };
      }),
    [homeApps, appsByPackage, ready]
  );

  const allAppItems = useMemo<AllAppsItem[]>(
    () =>
      apps.map((app) => ({
        packageName: app.packageName,
        label: app.label,
      })),
    [apps]
  );

  const handleLaunchHomeApp = useCallback(
    async (item: AppGridItem) => {
      const app = appsByPackage.get(item.packageName);
      if (!app) {
        router.push('/picker');
        return;
      }
      const launched = await launchApp(app.packageName, app.activityName);
      if (!launched) {
        router.push('/picker');
      }
    },
    [appsByPackage, router]
  );

  const handleLongPressHomeApp = useCallback(
    (item: AppGridItem) => {
      setHomeApps(homeApps.filter((name) => name !== item.packageName));
    },
    [homeApps, setHomeApps]
  );

  const handleLaunchInstalledApp = useCallback(
    async (packageName: string) => {
      const app = appsByPackage.get(packageName);
      if (!app) {
        return;
      }
      await launchApp(app.packageName, app.activityName);
    },
    [appsByPackage]
  );

  const openHomePicker = useCallback(() => {
    router.push('/picker');
  }, [router]);

  const openWorkspaceFolder = useCallback(
    (id: string) => {
      router.push(`/workspace/folder?workspaceId=${id}`);
    },
    [router]
  );

  const openWorkspaceManage = useCallback(
    (id: string) => {
      router.push(`/workspace/manage?workspaceId=${id}`);
    },
    [router]
  );

  const openOptions = useCallback(() => {
    Keyboard.dismiss();
    router.push('/options');
  }, [router]);

  const handleGateSolved = useCallback(() => {
    setAllAppsUnlocked(true);
  }, []);

  const handlePageSettled = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const nextPage = width > 0 ? Math.round(event.nativeEvent.contentOffset.x / width) : 0;
      const previousPage = pageRef.current;
      pageRef.current = nextPage;
      if (nextPage === 0 && previousPage !== 0) {
        Keyboard.dismiss();
        resetGate();
      }
    },
    [resetGate, width]
  );

  const folderHeader = useMemo(() => {
    if (workspaceTiles.length === 0) {
      return undefined;
    }
    return (
      <WorkspaceGrid
        workspaces={workspaceTiles}
        onPressWorkspace={openWorkspaceFolder}
        onLongPressWorkspace={openWorkspaceManage}
      />
    );
  }, [workspaceTiles, openWorkspaceFolder, openWorkspaceManage]);

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        decelerationRate="fast"
        keyboardShouldPersistTaps="handled"
        onMomentumScrollEnd={handlePageSettled}
        style={styles.pager}>
        <View style={pageStyle}>
          <Screen>
            <ScreenHeader title="Home" />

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
                items={homeItems}
                showIcons={settings.showIcons}
                onPressItem={handleLaunchHomeApp}
                onLongPressItem={handleLongPressHomeApp}
                emptyMessage={
                  workspaceTiles.length > 0
                    ? 'No home apps yet. Tap to add.'
                    : 'No apps yet. Tap to add.'
                }
                onPressEmpty={openHomePicker}
                header={folderHeader}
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
          <Screen>
            <ScreenHeader
              title="All apps"
              actionLabel="Options"
              onAction={openOptions}
              actionAccessibilityLabel="Open options"
            />

            {allAppsUnlocked ? (
              <AllAppsPanel items={allAppItems} onPressApp={handleLaunchInstalledApp} />
            ) : (
              <ChallengeGate key={gateResetKey} onSolved={handleGateSolved} />
            )}
          </Screen>
        </View>
      </ScrollView>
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
