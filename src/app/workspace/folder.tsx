import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { backOrHome } from '@/features/preview/navigation';
import { AppActionsSheet } from '@/components/app-actions-sheet';
import { AppGrid, type AppGridItem } from '@/components/app-grid';
import { ArrangeAppList } from '@/components/arrange-app-list';
import { Screen, ScreenHeader } from '@/components/screen';
import { SortSheet } from '@/components/sort-sheet';
import { ThemedText } from '@/components/themed-text';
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
import { launchAppOrShortcut } from '@/features/apps/launcher';
import { useAppActions } from '@/features/apps/use-app-actions';
import {
  useWorkspaceActions,
  useWorkspaceFolders,
  useWorkspaceHome,
  useWorkspaceSettings,
  useWorkspaceShortcutItems,
} from '@/features/workspaces/workspace-provider';
import { useArrangeShake } from '@/hooks/use-arrange-shake';

export default function WorkspaceFolderScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ workspaceId?: string }>();

  const { homeApps, homeWorkspaceSortOrder } = useWorkspaceHome();
  const workspaces = useWorkspaceFolders();
  const shortcutItems = useWorkspaceShortcutItems();
  const settings = useWorkspaceSettings();
  const {
    reorderWorkspaceApps,
    setWorkspaceSortOrder,
    removeWorkspaceApp,
    addHomeApp,
    addWorkspaceApp,
    addWorkspaceShortcut,
  } = useWorkspaceActions();
  const { appsByPackage, ready } = useApps();

  const workspace = workspaces.find((candidate) => candidate.id === params.workspaceId);
  const workspaceId = workspace?.id;

  const [sortVisible, setSortVisible] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [workspacePickerTarget, setWorkspacePickerTarget] = useState<{
    packageName: string;
    label: string;
  } | null>(null);

  const interactivePressRef = useRef(0);

  const folderActions = useAppActions(appsByPackage);
  const {
    menuItemId: folderMenuItemId,
    target: folderTarget,
    shortcuts: folderShortcuts,
    showMenuFor: showFolderMenu,
    clearMenu: clearFolderMenu,
    openActions: openFolderActions,
    closeActions: closeFolderActions,
    openTargetApp,
    openTargetShortcut,
    openTargetInfo,
  } = folderActions;
  const activeAddTarget =
    folderTarget && !folderTarget.unavailable && !folderTarget.shortcutId ? folderTarget : null;
  const activeTargetInHome = activeAddTarget
    ? homeApps.includes(activeAddTarget.packageName)
    : false;

  const enterEditMode = useCallback(() => {
    clearFolderMenu();
    setSortVisible(false);
    interactivePressRef.current = 0;
    setIsEditing(true);
  }, [clearFolderMenu]);

  const exitEditMode = useCallback(() => {
    setIsEditing(false);
    setIsDragging(false);
    interactivePressRef.current = 0;
  }, []);

  const shortcutItemsByKey = useMemo(() => buildShortcutItemMap(shortcutItems), [shortcutItems]);

  const resolvedItems = useMemo(() => {
    if (!workspace) {
      return [];
    }
    return sortLauncherItems(
      resolveLauncherItems(workspace.appPackages, appsByPackage, shortcutItemsByKey, ready),
      workspace.sortOrder
    );
  }, [appsByPackage, ready, shortcutItemsByKey, workspace]);

  const items = useMemo<AppGridItem[]>(
    () =>
      resolvedItems.map((item) => ({
        itemId: item.key,
        packageName: item.packageName,
        shortcutId: item.shortcutId,
        label: item.label,
        unavailable: false,
      })),
    [resolvedItems]
  );
  const canSort = items.length >= 2;
  const isArranging = isEditing && canSort;
  const shake = useArrangeShake(isArranging, isDragging);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isArranging) {
        exitEditMode();
        return true;
      }
      if (sortVisible) {
        setSortVisible(false);
        return true;
      }
      if (folderMenuItemId !== null && !folderTarget) {
        clearFolderMenu();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [clearFolderMenu, exitEditMode, folderMenuItemId, folderTarget, isArranging, sortVisible]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        clearFolderMenu();
        setSortVisible(false);
        exitEditMode();
      }
    });
    return () => subscription.remove();
  }, [clearFolderMenu, exitEditMode]);

  useFocusEffect(
    useCallback(() => {
      clearFolderMenu();
      setSortVisible(false);
      exitEditMode();
    }, [clearFolderMenu, exitEditMode])
  );

  const addedShortcutIds = useMemo(
    () => getShortcutIdsForPackage(workspace?.appPackages ?? [], folderTarget?.packageName),
    [folderTarget?.packageName, workspace?.appPackages]
  );

  const workspacePickerItems = useMemo<WorkspacePickerItem[]>(() => {
    if (!workspacePickerTarget) {
      return [];
    }
    return sortWorkspaces(workspaces, homeWorkspaceSortOrder).map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      icon: candidate.icon,
      appCount: ready
        ? candidate.appPackages.filter(
            (itemKey) =>
              resolveLauncherItem(itemKey, appsByPackage, shortcutItemsByKey, ready) !== null
          ).length
        : candidate.appPackages.length,
      added: candidate.appPackages.includes(workspacePickerTarget.packageName),
    }));
  }, [
    appsByPackage,
    homeWorkspaceSortOrder,
    ready,
    shortcutItemsByKey,
    workspacePickerTarget,
    workspaces,
  ]);

  const goBack = useCallback(() => {
    clearFolderMenu();
    backOrHome(router);
  }, [clearFolderMenu, router]);

  const openPicker = useCallback(() => {
    if (!workspaceId) {
      return;
    }
    clearFolderMenu();
    router.push(`/picker?workspaceId=${workspaceId}`);
  }, [clearFolderMenu, router, workspaceId]);

  const openSort = useCallback(() => {
    clearFolderMenu();
    setSortVisible(true);
  }, [clearFolderMenu]);

  const closeSort = useCallback(() => {
    setSortVisible(false);
  }, []);

  const handleSelectSort = useCallback(
    (sortOrder: SortOrder) => {
      if (!workspaceId) {
        return;
      }
      setWorkspaceSortOrder(workspaceId, sortOrder);
      setSortVisible(false);
    },
    [setWorkspaceSortOrder, workspaceId]
  );

  const handleReorder = useCallback(
    (orderedIds: string[]) => {
      if (!workspaceId) {
        return;
      }
      reorderWorkspaceApps(workspaceId, orderedIds);
    },
    [reorderWorkspaceApps, workspaceId]
  );

  const handleLaunch = useCallback(
    async (item: AppGridItem, event?: GestureResponderEvent) => {
      if (!workspaceId) {
        return;
      }
      clearFolderMenu();
      const app = appsByPackage.get(item.packageName);
      if (!app) {
        router.push(
          item.shortcutId
            ? `/workspace/manage?workspaceId=${workspaceId}`
            : `/picker?workspaceId=${workspaceId}`
        );
        return;
      }
      const launched = await launchAppOrShortcut(
        item.packageName,
        app.activityName,
        item.shortcutId,
        event?.nativeEvent.pageX,
        event?.nativeEvent.pageY
      );
      if (!launched) {
        router.push(`/workspace/manage?workspaceId=${workspaceId}`);
      }
    },
    [appsByPackage, clearFolderMenu, router, workspaceId]
  );

  const handleLongPress = useCallback(
    (item: AppGridItem) => {
      showFolderMenu(item.itemId);
    },
    [showFolderMenu]
  );

  const handleRemoveFromWorkspace = useCallback(() => {
    if (!workspaceId || !folderTarget) {
      return;
    }
    const itemId = folderTarget.itemId;
    closeFolderActions();
    removeWorkspaceApp(workspaceId, itemId);
  }, [closeFolderActions, folderTarget, removeWorkspaceApp, workspaceId]);

  const handleAddShortcutToWorkspace = useCallback(
    (shortcutId: string) => {
      if (!workspaceId || !folderTarget) {
        return;
      }
      const shortcut = folderShortcuts.find((candidate) => candidate.id === shortcutId);
      if (!shortcut) {
        return;
      }
      addWorkspaceShortcut(workspaceId, shortcutItemFromAppShortcut(shortcut));
    },
    [addWorkspaceShortcut, folderShortcuts, folderTarget, workspaceId]
  );

  const handleAddAppToHome = useCallback(() => {
    if (!activeAddTarget || activeTargetInHome) {
      return;
    }
    const { packageName } = activeAddTarget;
    closeFolderActions();
    addHomeApp(packageName);
  }, [activeAddTarget, activeTargetInHome, addHomeApp, closeFolderActions]);

  const handleOpenWorkspacePicker = useCallback(() => {
    if (!activeAddTarget) {
      return;
    }
    const target = {
      packageName: activeAddTarget.packageName,
      label: activeAddTarget.label,
    };
    closeFolderActions();
    setWorkspacePickerTarget(target);
  }, [activeAddTarget, closeFolderActions]);

  const handleSelectWorkspaceForApp = useCallback(
    (targetWorkspaceId: string) => {
      if (!workspacePickerTarget) {
        return;
      }
      const { packageName } = workspacePickerTarget;
      setWorkspacePickerTarget(null);
      addWorkspaceApp(targetWorkspaceId, packageName);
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

  if (!workspace) {
    return (
      <Screen>
        <ScreenHeader title="Workspace" onBack={goBack} backAccessibilityLabel="Go back to home" />
        <View style={styles.missing}>
          <ThemedText type="small" themeColor="textTertiary">
            This workspace no longer exists.
          </ThemedText>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader
        title={workspace.name}
        onBack={isArranging ? exitEditMode : goBack}
        backAccessibilityLabel={isArranging ? 'Exit rearrange mode' : 'Go back to home'}
        secondaryActionIcon={!isArranging && canSort ? UI_ICONS.sort : undefined}
        onSecondaryAction={!isArranging && canSort ? openSort : undefined}
        secondaryActionAccessibilityLabel={`Sort ${workspace.name} apps`}
        actionLabel={isArranging ? 'Done' : undefined}
        actionIcon={isArranging ? undefined : UI_ICONS.plus}
        onAction={isArranging ? exitEditMode : openPicker}
        actionAccessibilityLabel={
          isArranging ? 'Done rearranging' : `Add apps to ${workspace.name}`
        }
      />

      <View style={[styles.list, { paddingBottom: insets.bottom }]}>
        {isArranging ? (
          <View style={styles.arrange}>
            <ArrangeAppList
              items={items}
              showIcons={settings.showIcons}
              onReorder={handleReorder}
              onDragActiveChange={setIsDragging}
              shake={shake}
              scrollable
            />
          </View>
        ) : (
          <AppGrid
            items={items}
            showIcons={settings.showIcons}
            onPressItem={handleLaunch}
            onLongPressItem={handleLongPress}
            onEnterEditMode={canSort ? enterEditMode : undefined}
            interactivePressRef={interactivePressRef}
            activeMenuItemId={folderMenuItemId}
            onPressMenu={openFolderActions}
            emptyMessage="No apps yet. Tap to add."
            onPressEmpty={openPicker}
          />
        )}
      </View>

      {sortVisible ? (
        <SortSheet
          activeSort={workspace.sortOrder}
          onSelect={handleSelectSort}
          onClose={closeSort}
          onArrange={enterEditMode}
          sheetTitle="SORT APPS"
          arrangeLabel="Arrange apps"
          arrangeDescription="Press and hold an app, then drag to rearrange"
        />
      ) : null}

      {folderTarget ? (
        <AppActionsSheet
          appLabel={folderTarget.label}
          unavailable={folderTarget.unavailable}
          shortcuts={folderShortcuts}
          removeLabel={`Remove from ${workspace.name}`}
          onOpen={openTargetApp}
          onOpenShortcut={openTargetShortcut}
          onOpenAppInfo={openTargetInfo}
          onAddShortcut={handleAddShortcutToWorkspace}
          shortcutDestinationLabel={workspace.name}
          addedShortcutIds={addedShortcutIds}
          onAddToHome={activeAddTarget ? handleAddAppToHome : undefined}
          homeContainsApp={activeTargetInHome}
          onAddToWorkspace={activeAddTarget ? handleOpenWorkspacePicker : undefined}
          onRemove={handleRemoveFromWorkspace}
          onClose={closeFolderActions}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  arrange: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.one,
  },
  missing: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
});
