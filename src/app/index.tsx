import { useFocusEffect, useRouter } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
  type RefObject,
} from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
  View,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { usePageWidth } from '@/features/preview/components/preview-frame';
import { usePreviewHomeRegistration } from '@/features/preview/preview-context';
import { useWebPagerDrag } from '@/features/preview/use-web-pager-drag';
import { AllAppsPanel, type AllAppsItem } from '@/components/all-apps-panel';
import { AppActionsSheet } from '@/components/app-actions-sheet';
import { AppGrid, type AppGridItem } from '@/components/app-grid';
import { BatteryIndicator } from '@/components/battery-indicator';
import { ChallengeGate } from '@/features/challenge/components/challenge-gate';
import { ClockDisplay } from '@/components/clock-display';
import { HomeArrangeView } from '@/components/home-arrange-view';
import { QuickAction } from '@/components/quick-action';
import { Screen, ScreenHeader } from '@/components/screen';
import { SortSheet } from '@/components/sort-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WorkspaceGrid, type WorkspaceTileItem } from '@/components/workspace-grid';
import {
  WorkspacePickerSheet,
  type WorkspacePickerItem,
} from '@/components/workspace-picker-sheet';
import { getShortcutIdsForPackage } from '@/constants/launcher-items';
import { sortWorkspaces, type SortOrder } from '@/constants/sort';
import { Spacing } from '@/constants/theme';
import { UI_ICONS } from '@/constants/ui-icons';
import { useApps } from '@/features/apps/apps-provider';
import {
  buildShortcutItemMap,
  resolveLauncherItem,
  resolveLauncherItems,
  shortcutItemFromAppShortcut,
  sortLauncherItems,
} from '@/features/apps/launcher-items';
import {
  addListener,
  getCachedLauncherStatus,
  isNativeAvailable,
  launchApp,
  launchAppOrShortcut,
  NativeClockView,
  openCalendar,
  openCamera,
  openClock,
  openDialer,
  openSearch,
  refreshLauncherStatus,
  refreshWindow,
} from '@/features/apps/launcher';
import { useAppActions } from '@/features/apps/use-app-actions';
import { useBatteryStatus } from '@/features/apps/use-battery';
import { useDateLabel } from '@/features/apps/use-date-label';
import { HomePrompt } from '@/features/apps/components/home-prompt';
import { HomeEmptySetup } from '@/features/workspaces/components/home-empty-setup';
import { useAppUpdate } from '@/features/updates/use-app-update';
import {
  useWorkspaceActions,
  useWorkspaceBootstrap,
  useWorkspaceFolders,
  useWorkspaceHome,
  useWorkspaceSettings,
  useWorkspaceShortcutItems,
} from '@/features/workspaces/workspace-provider';
import { useArrangeShake } from '@/hooks/use-arrange-shake';
import { useSwipeUp } from '@/hooks/use-swipe-up';
import { useTheme } from '@/hooks/use-theme';

const BACKGROUND_GATE_RESET_DELAY_MS = 350;

function PagerFrame({
  containerRef,
  children,
}: PropsWithChildren<{ containerRef: RefObject<ViewInstance | null> }>) {
  if (Platform.OS !== 'web') return children;
  return (
    <View ref={containerRef} style={styles.pager}>
      {children}
    </View>
  );
}

export default function WorkspaceHomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useTheme();
  const width = usePageWidth();

  const { homeApps, homeSortOrder, homeWorkspaceSortOrder } = useWorkspaceHome();
  const workspaces = useWorkspaceFolders();
  const shortcutItems = useWorkspaceShortcutItems();
  const settings = useWorkspaceSettings();
  const { onboarded, setupComplete } = useWorkspaceBootstrap();
  const {
    reorderHomeApps,
    reorderWorkspaces,
    setHomeSortOrder,
    setHomeWorkspaceSortOrder,
    removeHomeApp,
    addHomeShortcut,
    addHomeApp,
    addWorkspaceApp,
  } = useWorkspaceActions();
  const { apps, appsByPackage, ready } = useApps();

  const [launcherStatus, setLauncherStatus] = useState(getCachedLauncherStatus);
  const [promptDismissed, setPromptDismissed] = useState(false);
  const [allAppsUnlocked, setAllAppsUnlocked] = useState(false);
  const [gateResetKey, setGateResetKey] = useState(0);
  const [homeSortVisible, setHomeSortVisible] = useState(false);
  const [isDraggingHomeApps, setIsDraggingHomeApps] = useState(false);
  const [isDraggingWorkspaces, setIsDraggingWorkspaces] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [workspaceGridSize, setWorkspaceGridSize] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [page, setPage] = useState(0);
  const [isHomeFocused, setIsHomeFocused] = useState(false);
  const [isAppActive, setIsAppActive] = useState(AppState.currentState === 'active');
  const [workspacePickerTarget, setWorkspacePickerTarget] = useState<{
    packageName: string;
    label: string;
  } | null>(null);

  const interactivePressRef = useRef(0);
  const hasFocusedHomeRef = useRef(false);
  const isDragging = isDraggingHomeApps || isDraggingWorkspaces;
  const shake = useArrangeShake(isEditing, isDragging);
  const { update, restart, download, isApplying, isDownloading, isRestarting, downloadProgress } =
    useAppUpdate();
  const battery = useBatteryStatus();
  const { label: dateLabel, refresh: refreshDateLabel } = useDateLabel();
  const updateBusy = isApplying || isDownloading || isRestarting;
  const updateProgress =
    typeof downloadProgress === 'number' ? Math.round(downloadProgress * 100) : null;

  const homeActions = useAppActions(appsByPackage);
  const allAppsActions = useAppActions(appsByPackage);
  const {
    menuItemId: homeMenuItemId,
    target: homeTarget,
    showMenuFor: showHomeMenu,
    clearMenu: clearHomeMenu,
    closeActions: closeHomeActions,
    openActions: openHomeActions,
  } = homeActions;
  const {
    menuItemId: allAppsMenuItemId,
    target: allAppsTarget,
    showMenuFor: showAllAppsMenu,
    clearMenu: clearAllAppsMenu,
    openActions: openAllAppsActions,
  } = allAppsActions;
  const activeActions = homeTarget ? homeActions : allAppsTarget ? allAppsActions : null;
  const activeIsHomeSheet = Boolean(homeTarget);
  const activeTargetPackage = activeActions?.target?.packageName ?? null;
  const activeAddTarget =
    activeActions?.target && !activeActions.target.unavailable && !activeActions.target.shortcutId
      ? activeActions.target
      : null;
  const activeTargetInHome = activeAddTarget
    ? homeApps.includes(activeAddTarget.packageName)
    : false;
  const activeAddedShortcutIds = useMemo(
    () => getShortcutIdsForPackage(homeApps, activeTargetPackage),
    [activeTargetPackage, homeApps]
  );

  const pagerRef = useRef<ScrollViewInstance>(null);
  const pageRef = useRef(0);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const appStateRef = useRef(AppState.currentState);

  const pageStyle = useMemo(
    () => (Platform.OS === 'web' ? ({ width, height: '100%' } as const) : { width }),
    [width]
  );

  const clearResetTimer = useCallback(() => {
    if (resetTimerRef.current !== null) {
      clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  }, []);

  const resetGate = useCallback(() => {
    clearAllAppsMenu();
    setAllAppsUnlocked(false);
    setGateResetKey((current) => current + 1);
  }, [clearAllAppsMenu]);

  const enterEditMode = useCallback(() => {
    clearHomeMenu();
    setHomeSortVisible(false);
    interactivePressRef.current = 0;
    setIsEditing(true);
  }, [clearHomeMenu]);

  const exitEditMode = useCallback(() => {
    setIsEditing(false);
    setIsDraggingHomeApps(false);
    setIsDraggingWorkspaces(false);
    interactivePressRef.current = 0;
  }, []);

  const markInteractivePress = useCallback(() => {
    interactivePressRef.current = Date.now();
  }, []);

  const handleWorkspaceGridSize = useCallback((size: { width: number; height: number }) => {
    setWorkspaceGridSize((current) =>
      current && current.width === size.width && current.height === size.height ? current : size
    );
  }, []);

  const goToWorkspace = useCallback(
    (animated = true) => {
      clearResetTimer();
      clearHomeMenu();
      setHomeSortVisible(false);
      exitEditMode();
      // Home can arrive mid-swipe, before the pager reports a new settled page.
      pagerRef.current?.scrollTo({ x: 0, animated });
      setPage(0);
      if (pageRef.current === 0) {
        return;
      }
      Keyboard.dismiss();
      pageRef.current = 0;
      resetGate();
    },
    [clearHomeMenu, clearResetTimer, exitEditMode, resetGate]
  );

  useEffect(() => {
    if (!onboarded) {
      router.replace('/onboarding');
      return;
    }
    if (!setupComplete && !workspaces.length && homeApps.length === 0) {
      router.replace('/starter');
    }
  }, [homeApps.length, onboarded, router, setupComplete, workspaces.length]);

  const syncStatus = useCallback(() => {
    void refreshLauncherStatus().then((next) => {
      setLauncherStatus((current) =>
        current.isDefault === next.isDefault && current.isStale === next.isStale ? current : next
      );
    });
  }, []);

  useEffect(() => {
    const subscription = addListener('onDefaultLauncherResult', syncStatus);
    return () => {
      subscription.remove();
    };
  }, [syncStatus]);

  // With launchMode="singleTask", pressing Home while already here delivers onNewIntent
  // instead of recreating the activity. Treat that as "return to a clean workspace".
  useEffect(() => {
    const subscription = addListener('onHomePressed', () => {
      goToWorkspace(false);
      if (appStateRef.current === 'active') refreshWindow();
    });
    return () => subscription.remove();
  }, [goToWorkspace]);

  // Defer the gate reset slightly on background so opening an app from All Apps does not compete
  // with React re-renders or scroll work during the launch transition.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;
      setIsAppActive(nextState === 'active');

      if (nextState === 'background') {
        clearHomeMenu();
        setHomeSortVisible(false);
        exitEditMode();
        if (pageRef.current !== 0) {
          clearResetTimer();
          resetTimerRef.current = setTimeout(() => {
            resetTimerRef.current = null;
            goToWorkspace(false);
          }, BACKGROUND_GATE_RESET_DELAY_MS);
        }
        return;
      }

      if (nextState === 'active' && prevState !== 'active') {
        clearResetTimer();
        // A backgrounded drag may never report its final offset, even on page zero.
        goToWorkspace(false);
        syncStatus();
      }
    });
    return () => {
      clearResetTimer();
      subscription.remove();
    };
  }, [clearHomeMenu, clearResetTimer, exitEditMode, goToWorkspace, syncStatus]);

  // Keep the listener focused on Home so pushed screens (Options, settings, a workspace folder)
  // still receive their own BACK; at the Home root, consume BACK so Android never finishes the
  // launcher and leaves the user on a blank wallpaper.
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (isEditing) {
          exitEditMode();
          return true;
        }
        if (homeSortVisible) {
          setHomeSortVisible(false);
          return true;
        }
        if (pageRef.current === 0 && homeMenuItemId !== null) {
          clearHomeMenu();
          return true;
        }
        if (pageRef.current !== 0 && allAppsMenuItemId !== null) {
          clearAllAppsMenu();
          return true;
        }
        if (pageRef.current !== 0) {
          goToWorkspace(true);
          return true;
        }
        return true;
      });
      return () => subscription.remove();
    }, [
      allAppsMenuItemId,
      clearAllAppsMenu,
      clearHomeMenu,
      exitEditMode,
      goToWorkspace,
      homeMenuItemId,
      homeSortVisible,
      isEditing,
    ])
  );

  useFocusEffect(
    useCallback(() => {
      // Reset on focus, never on blur. Blur fires in the same commit that pushes the next screen,
      // before that screen has painted — so scrolling there burned a frame showing the workspace.
      if (hasFocusedHomeRef.current) {
        refreshDateLabel();
      } else {
        hasFocusedHomeRef.current = true;
      }
      setIsHomeFocused(true);
      syncStatus();
      exitEditMode();
      if (pageRef.current !== 0 || Platform.OS === 'web') {
        goToWorkspace(false);
      } else {
        clearHomeMenu();
      }
      return () => setIsHomeFocused(false);
    }, [clearHomeMenu, exitEditMode, goToWorkspace, refreshDateLabel, syncStatus])
  );

  const shortcutItemsByKey = useMemo(() => buildShortcutItemMap(shortcutItems), [shortcutItems]);

  const workspacePickerItems = useMemo<WorkspacePickerItem[]>(() => {
    if (!workspacePickerTarget) {
      return [];
    }
    const sortedWorkspaces = sortWorkspaces(workspaces, homeWorkspaceSortOrder);
    return sortedWorkspaces.map((workspace) => ({
      id: workspace.id,
      name: workspace.name,
      icon: workspace.icon,
      appCount: ready
        ? workspace.appPackages.filter(
            (itemKey) =>
              resolveLauncherItem(itemKey, appsByPackage, shortcutItemsByKey, ready) !== null
          ).length
        : workspace.appPackages.length,
      added: workspace.appPackages.includes(workspacePickerTarget.packageName),
    }));
  }, [
    appsByPackage,
    homeWorkspaceSortOrder,
    ready,
    shortcutItemsByKey,
    workspacePickerTarget,
    workspaces,
  ]);

  const workspaceTiles = useMemo<WorkspaceTileItem[]>(() => {
    const sortedWorkspaces = sortWorkspaces(workspaces, homeWorkspaceSortOrder);
    return sortedWorkspaces.map((workspace) => ({
      id: workspace.id,
      name: workspace.name,
      icon: workspace.icon,
      appCount: ready
        ? workspace.appPackages.filter(
            (itemKey) =>
              resolveLauncherItem(itemKey, appsByPackage, shortcutItemsByKey, ready) !== null
          ).length
        : workspace.appPackages.length,
    }));
  }, [appsByPackage, homeWorkspaceSortOrder, ready, shortcutItemsByKey, workspaces]);

  // WorkspaceGrid's measured height excludes its bottom margin; the list's first row also follows
  // the content container's top padding.
  const folderHeaderHeight =
    workspaceTiles.length > 0 && workspaceGridSize
      ? workspaceGridSize.height + Spacing.three + Spacing.one
      : 0;

  const resolvedHomeItems = useMemo(() => {
    const resolved = resolveLauncherItems(homeApps, appsByPackage, shortcutItemsByKey, ready);
    return sortLauncherItems(resolved, homeSortOrder);
  }, [appsByPackage, homeApps, homeSortOrder, ready, shortcutItemsByKey]);

  const homeItems = useMemo<AppGridItem[]>(
    () =>
      resolvedHomeItems.map((item) => ({
        itemId: item.key,
        packageName: item.packageName,
        shortcutId: item.shortcutId,
        label: item.label,
        unavailable: false,
      })),
    [resolvedHomeItems]
  );

  const handleLaunchHomeApp = useCallback(
    async (item: AppGridItem, event?: GestureResponderEvent) => {
      clearHomeMenu();
      const app = appsByPackage.get(item.packageName);
      if (!app && !item.shortcutId) {
        router.push('/picker');
        return;
      }
      const launched = await launchAppOrShortcut(
        item.packageName,
        app?.activityName ?? '',
        item.shortcutId,
        event?.nativeEvent.pageX,
        event?.nativeEvent.pageY
      );
      if (!launched && !item.shortcutId) {
        router.push('/picker');
      }
    },
    [appsByPackage, clearHomeMenu, router]
  );

  const handleLongPressHomeApp = useCallback(
    (item: AppGridItem) => {
      showHomeMenu(item.itemId);
    },
    [showHomeMenu]
  );

  const handleLaunchInstalledApp = useCallback(
    async (packageName: string, event?: GestureResponderEvent) => {
      clearAllAppsMenu();
      const app = appsByPackage.get(packageName);
      if (!app) {
        return;
      }
      await launchApp(
        app.packageName,
        app.activityName,
        event?.nativeEvent.pageX,
        event?.nativeEvent.pageY
      );
    },
    [appsByPackage, clearAllAppsMenu]
  );

  const handleLongPressInstalledApp = useCallback(
    (item: AllAppsItem) => {
      showAllAppsMenu(item.packageName);
    },
    [showAllAppsMenu]
  );

  const handleRemoveFromHome = useCallback(() => {
    if (!homeTarget) {
      return;
    }
    const itemId = homeTarget.itemId;
    closeHomeActions();
    removeHomeApp(itemId);
  }, [closeHomeActions, homeTarget, removeHomeApp]);

  const handleAddShortcutToHome = useCallback(
    (shortcutId: string) => {
      if (!activeActions?.target) {
        return;
      }
      const shortcut = activeActions.shortcuts.find((candidate) => candidate.id === shortcutId);
      if (!shortcut) {
        return;
      }
      addHomeShortcut(shortcutItemFromAppShortcut(shortcut));
    },
    [activeActions, addHomeShortcut]
  );

  const handleAddAppToHome = useCallback(() => {
    if (!activeAddTarget || activeTargetInHome) {
      return;
    }
    const { packageName } = activeAddTarget;
    activeActions?.closeActions();
    addHomeApp(packageName);
  }, [activeActions, activeAddTarget, activeTargetInHome, addHomeApp]);

  const handleOpenWorkspacePicker = useCallback(() => {
    if (!activeAddTarget) {
      return;
    }
    const target = {
      packageName: activeAddTarget.packageName,
      label: activeAddTarget.label,
    };
    activeActions?.closeActions();
    setWorkspacePickerTarget(target);
  }, [activeActions, activeAddTarget]);

  const handleSelectWorkspaceForApp = useCallback(
    (workspaceId: string) => {
      if (!workspacePickerTarget) {
        return;
      }
      const { packageName } = workspacePickerTarget;
      setWorkspacePickerTarget(null);
      addWorkspaceApp(workspaceId, packageName);
    },
    [addWorkspaceApp, workspacePickerTarget]
  );

  const handleCreateWorkspaceForApp = useCallback(() => {
    if (!workspacePickerTarget) {
      return;
    }
    const { packageName } = workspacePickerTarget;
    setWorkspacePickerTarget(null);
    router.push(`/workspace/new?packageName=${encodeURIComponent(packageName)}`);
  }, [router, workspacePickerTarget]);

  const handleCloseWorkspacePicker = useCallback(() => {
    setWorkspacePickerTarget(null);
  }, []);

  const openHomePicker = useCallback(() => {
    clearHomeMenu();
    router.push('/picker');
  }, [clearHomeMenu, router]);

  const openNewWorkspace = useCallback(() => {
    clearHomeMenu();
    router.push('/workspace/new');
  }, [clearHomeMenu, router]);

  const openImportLayout = useCallback(() => {
    clearHomeMenu();
    router.push('/layout/import');
  }, [clearHomeMenu, router]);

  const openHomeSort = useCallback(() => {
    clearHomeMenu();
    setHomeSortVisible(true);
  }, [clearHomeMenu]);

  const closeHomeSort = useCallback(() => {
    setHomeSortVisible(false);
  }, []);

  const handleSelectHomeSort = useCallback(
    (sortOrder: SortOrder) => {
      setHomeSortOrder(sortOrder);
      setHomeSortVisible(false);
    },
    [setHomeSortOrder]
  );

  const handleSelectWorkspaceSort = useCallback(
    (sortOrder: SortOrder) => {
      setHomeWorkspaceSortOrder(sortOrder);
      setHomeSortVisible(false);
    },
    [setHomeWorkspaceSortOrder]
  );

  const openWorkspaceFolder = useCallback(
    (id: string) => {
      clearHomeMenu();
      router.push(`/workspace/folder?workspaceId=${id}`);
    },
    [clearHomeMenu, router]
  );

  const openWorkspaceManage = useCallback(
    (id: string) => {
      clearHomeMenu();
      router.push(`/workspace/manage?workspaceId=${id}`);
    },
    [clearHomeMenu, router]
  );

  const openOptions = useCallback(() => {
    clearAllAppsMenu();
    Keyboard.dismiss();
    exitEditMode();
    router.push('/options');
  }, [clearAllAppsMenu, exitEditMode, router]);

  const handleGateSolved = useCallback(() => {
    setAllAppsUnlocked(true);
  }, []);

  const handlePageSettled = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const nextPage = width > 0 ? Math.round(event.nativeEvent.contentOffset.x / width) : 0;
      const previousPage = pageRef.current;
      if (nextPage !== previousPage && appStateRef.current === 'active') refreshWindow();
      pageRef.current = nextPage;
      setPage(nextPage);
      if (nextPage === 0 && previousPage !== 0) {
        Keyboard.dismiss();
        resetGate();
      } else if (nextPage !== 0 && previousPage === 0) {
        clearHomeMenu();
        setHomeSortVisible(false);
        exitEditMode();
      }
    },
    [clearHomeMenu, exitEditMode, resetGate, width]
  );

  const goToAllApps = useCallback(() => {
    clearResetTimer();
    clearHomeMenu();
    setHomeSortVisible(false);
    exitEditMode();
    pagerRef.current?.scrollTo({ x: width, animated: true });
    pageRef.current = 1;
    setPage(1);
  }, [clearHomeMenu, clearResetTimer, exitEditMode, width]);

  const handleSnapPage = useCallback(
    (nextPage: 0 | 1) => {
      if (nextPage === pageRef.current) return;
      pageRef.current = nextPage;
      setPage(nextPage);
      if (nextPage === 0) {
        Keyboard.dismiss();
        resetGate();
      }
    },
    [resetGate]
  );

  const pagerContainerRef = useWebPagerDrag({
    pagerRef,
    width,
    pageRef,
    enabled: !isEditing && !isDraggingHomeApps && !isDraggingWorkspaces,
    onSnapPage: handleSnapPage,
  });

  const handleSwipeUpSearch = useCallback(() => {
    clearHomeMenu();
    exitEditMode();
    void openSearch();
  }, [clearHomeMenu, exitEditMode]);

  const handlePreviewHome = useCallback(() => goToWorkspace(true), [goToWorkspace]);
  usePreviewHomeRegistration({
    page,
    goHome: handlePreviewHome,
    goApps: goToAllApps,
  });

  const handleOpenClock = useCallback(() => {
    clearHomeMenu();
    exitEditMode();
    void openClock();
  }, [clearHomeMenu, exitEditMode]);

  const handleOpenCalendar = useCallback(() => {
    clearHomeMenu();
    exitEditMode();
    void openCalendar();
  }, [clearHomeMenu, exitEditMode]);

  const clockTitle = useMemo(
    () => (
      <ClockDisplay
        nativeView={NativeClockView}
        dateLabel={dateLabel}
        onPressClock={handleOpenClock}
        onPressDate={handleOpenCalendar}
        dateAccessibilityLabel={`Open calendar, ${dateLabel}`}
      />
    ),
    [dateLabel, handleOpenCalendar, handleOpenClock]
  );

  const batteryTrailing = useMemo(
    () =>
      battery ? (
        <BatteryIndicator
          percentage={battery.percentage}
          charging={battery.charging}
          active={isHomeFocused && isAppActive && page === 0}
        />
      ) : undefined,
    [battery, isAppActive, isHomeFocused, page]
  );

  const footerSwipeUpHandlers = useSwipeUp({
    onSwipeUp: handleSwipeUpSearch,
    capture: true,
  });

  const folderHeader = useMemo(() => {
    if (workspaceTiles.length === 0) {
      return undefined;
    }
    return (
      <WorkspaceGrid
        workspaces={workspaceTiles}
        onPressWorkspace={openWorkspaceFolder}
        onLongPressWorkspace={openWorkspaceManage}
        onPressInWorkspace={markInteractivePress}
        onSizeChange={handleWorkspaceGridSize}
      />
    );
  }, [
    workspaceTiles,
    openWorkspaceFolder,
    openWorkspaceManage,
    markInteractivePress,
    handleWorkspaceGridSize,
  ]);

  if (!onboarded) return null;

  const canSortHome = (homeApps.length >= 2 || workspaceTiles.length >= 2) && !isEditing;

  return (
    <ThemedView style={styles.container}>
      <PagerFrame containerRef={pagerContainerRef}>
        <ScrollView
          ref={pagerRef}
          testID="home-pager"
          horizontal
          pagingEnabled
          scrollEnabled={!isEditing && !isDraggingHomeApps && !isDraggingWorkspaces}
          showsHorizontalScrollIndicator={false}
          bounces={false}
          decelerationRate="fast"
          keyboardShouldPersistTaps="always"
          scrollEventThrottle={Platform.OS === 'web' ? 16 : undefined}
          onScroll={Platform.OS === 'web' ? handlePageSettled : undefined}
          onMomentumScrollEnd={handlePageSettled}
          style={styles.pager}>
          <View style={pageStyle}>
            <Screen>
              <ScreenHeader
                title="Clock"
                titleElement={clockTitle}
                trailing={batteryTrailing}
                actionLabel={isEditing ? 'Done' : undefined}
                actionIcon={canSortHome ? UI_ICONS.sort : undefined}
                onAction={isEditing ? exitEditMode : canSortHome ? openHomeSort : undefined}
                actionAccessibilityLabel={isEditing ? 'Done rearranging' : 'Sort or arrange home'}
              />

              {update ? (
                <Pressable
                  onPress={() => {
                    void (update.kind === 'ota' ? restart() : download());
                  }}
                  disabled={update.kind === 'ota' && updateBusy}
                  accessibilityRole="button"
                  accessibilityLabel={
                    update.kind === 'ota'
                      ? updateBusy
                        ? 'Applying update, please wait'
                        : 'Restart to apply the new version'
                      : `Download version ${update.version ?? ''} APK`
                  }
                  accessibilityState={{
                    busy: update.kind === 'ota' && updateBusy,
                    disabled: update.kind === 'ota' && updateBusy,
                  }}
                  style={({ pressed }) => [
                    styles.banner,
                    styles.updateBanner,
                    pressed && !updateBusy && styles.pressed,
                  ]}>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    numberOfLines={1}
                    style={styles.updateText}>
                    {update.kind === 'ota'
                      ? updateBusy
                        ? isRestarting
                          ? 'Restarting to apply update…'
                          : isDownloading
                            ? updateProgress !== null && updateProgress > 0
                              ? `Downloading update… ${updateProgress}%`
                              : 'Downloading update…'
                            : 'Applying update…'
                        : update.version
                          ? `Version ${update.version} is ready`
                          : 'A new version is ready'
                      : `Version ${update.version} is available`}
                  </ThemedText>
                  {update.kind === 'ota' && updateBusy ? (
                    <ActivityIndicator size="small" color={theme.textSecondary} />
                  ) : (
                    <ThemedText type="small" themeColor="text">
                      {update.kind === 'ota' ? 'Restart' : 'Download'}
                    </ThemedText>
                  )}
                </Pressable>
              ) : null}

              {isNativeAvailable && !launcherStatus.isDefault && !isEditing && !promptDismissed ? (
                <HomePrompt
                  stale={launcherStatus.isStale}
                  refresh={syncStatus}
                  onDismiss={() => setPromptDismissed(true)}
                />
              ) : null}

              {!isNativeAvailable ? (
                <View style={styles.banner}>
                  <ThemedText type="small" themeColor="textTertiary">
                    App list unavailable in Expo Go. Use a development build.
                  </ThemedText>
                </View>
              ) : null}

              <View style={styles.list}>
                {isEditing ? (
                  <HomeArrangeView
                    workspaces={workspaceTiles}
                    workspaceSize={workspaceGridSize}
                    apps={homeItems}
                    showIcons={settings.showIcons}
                    onReorderWorkspaces={reorderWorkspaces}
                    onReorderApps={reorderHomeApps}
                    onWorkspaceDragActiveChange={setIsDraggingWorkspaces}
                    onAppDragActiveChange={setIsDraggingHomeApps}
                    shake={shake}
                  />
                ) : (
                  <AppGrid
                    items={homeItems}
                    showIcons={settings.showIcons}
                    onPressItem={handleLaunchHomeApp}
                    onLongPressItem={handleLongPressHomeApp}
                    onEnterEditMode={enterEditMode}
                    interactivePressRef={interactivePressRef}
                    activeMenuItemId={homeMenuItemId}
                    onPressMenu={openHomeActions}
                    emptyMessage={
                      workspaceTiles.length > 0
                        ? 'No home apps yet. Tap to add.'
                        : 'No apps yet. Tap to add.'
                    }
                    onPressEmpty={openHomePicker}
                    emptyContent={
                      setupComplete && homeApps.length === 0 && workspaces.length === 0 ? (
                        <HomeEmptySetup
                          onAddApps={openHomePicker}
                          onNewWorkspace={openNewWorkspace}
                          onImportLayout={openImportLayout}
                        />
                      ) : undefined
                    }
                    onSwipeUp={handleSwipeUpSearch}
                    header={folderHeader}
                    headerHeight={folderHeaderHeight}
                  />
                )}
              </View>

              {!isEditing && !launcherStatus.isDefault ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.gestures}>
                  Swipe left for All apps · Swipe up to search
                </ThemedText>
              ) : null}
              <View
                {...footerSwipeUpHandlers}
                style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
                <QuickAction
                  label="Phone"
                  accessibilityLabel="Open the phone"
                  onPress={openDialer}
                />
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

              {settings.disableFriction || allAppsUnlocked ? (
                <AllAppsPanel
                  items={apps}
                  onPressApp={handleLaunchInstalledApp}
                  activeMenuPackage={allAppsMenuItemId}
                  onLongPressApp={handleLongPressInstalledApp}
                  onPressAppMenu={openAllAppsActions}
                />
              ) : (
                <ChallengeGate key={gateResetKey} onSolved={handleGateSolved} />
              )}
            </Screen>
          </View>
        </ScrollView>
      </PagerFrame>

      {homeSortVisible ? (
        <SortSheet
          activeSort={homeSortOrder}
          onSelect={handleSelectHomeSort}
          workspaceSort={{
            activeSort: homeWorkspaceSortOrder,
            onSelect: handleSelectWorkspaceSort,
          }}
          onClose={closeHomeSort}
          onArrange={enterEditMode}
        />
      ) : null}

      {activeActions?.target ? (
        <AppActionsSheet
          appLabel={activeActions.target.label}
          unavailable={activeActions.target.unavailable}
          shortcuts={activeActions.shortcuts}
          removeLabel={activeIsHomeSheet ? 'Remove from Home' : undefined}
          onOpen={activeActions.openTargetApp}
          onOpenShortcut={activeActions.openTargetShortcut}
          onOpenAppInfo={activeActions.openTargetInfo}
          onAddShortcut={handleAddShortcutToHome}
          shortcutDestinationLabel="Home"
          addedShortcutIds={activeAddedShortcutIds}
          onAddToHome={activeAddTarget ? handleAddAppToHome : undefined}
          homeContainsApp={activeTargetInHome}
          onAddToWorkspace={activeAddTarget ? handleOpenWorkspacePicker : undefined}
          onRemove={activeIsHomeSheet ? handleRemoveFromHome : undefined}
          onClose={activeActions.closeActions}
        />
      ) : null}

      {workspacePickerTarget ? (
        <WorkspacePickerSheet
          appLabel={workspacePickerTarget.label}
          workspaces={workspacePickerItems}
          onSelect={handleSelectWorkspaceForApp}
          onCreateWorkspace={handleCreateWorkspaceForApp}
          onClose={handleCloseWorkspacePicker}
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
  updateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  updateText: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
  gestures: { textAlign: 'center', paddingHorizontal: Spacing.three },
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
