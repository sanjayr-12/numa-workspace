import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppActionsSheet } from '@/components/app-actions-sheet';
import { AppGrid, type AppGridItem } from '@/components/app-grid';
import { Screen, ScreenHeader } from '@/components/screen';
import { SortSheet } from '@/components/sort-sheet';
import { ThemedText } from '@/components/themed-text';
import { sortPackages, type SortOrder } from '@/constants/sort';
import { Spacing } from '@/constants/theme';
import { UI_ICONS } from '@/constants/ui-icons';
import { useApps } from '@/features/apps/apps-provider';
import { launchApp } from '@/features/apps/launcher';
import { useAppActions } from '@/features/apps/use-app-actions';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';

export default function WorkspaceFolderScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ workspaceId?: string }>();

  const { workspaces, reorderWorkspaceApps, setWorkspaceSortOrder, removeWorkspaceApp, settings } =
    useWorkspaces();
  const { appsByPackage, ready } = useApps();

  const workspace = workspaces.find((candidate) => candidate.id === params.workspaceId);
  const workspaceId = workspace?.id;

  const [sortVisible, setSortVisible] = useState(false);

  const folderActions = useAppActions(appsByPackage);
  const {
    menuPackage: folderMenuPackage,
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

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sortVisible) {
        setSortVisible(false);
        return true;
      }
      if (folderMenuPackage !== null && !folderTarget) {
        clearFolderMenu();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [clearFolderMenu, folderMenuPackage, folderTarget, sortVisible]);

  useFocusEffect(
    useCallback(() => {
      clearFolderMenu();
      setSortVisible(false);
    }, [clearFolderMenu])
  );

  const sortedPackages = useMemo(() => {
    if (!workspace) {
      return [];
    }
    const packages = ready
      ? workspace.appPackages.filter((packageName) => appsByPackage.has(packageName))
      : workspace.appPackages;
    return sortPackages(
      packages,
      workspace.sortOrder,
      (packageName) => appsByPackage.get(packageName)?.label ?? packageName
    );
  }, [appsByPackage, ready, workspace]);

  const items = useMemo<AppGridItem[]>(
    () =>
      sortedPackages.map((packageName) => {
        const app = appsByPackage.get(packageName);
        return {
          packageName,
          label: app?.label ?? null,
          unavailable: false,
        };
      }),
    [sortedPackages, appsByPackage]
  );

  const goBack = useCallback(() => {
    clearFolderMenu();
    router.back();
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
    (orderedPackages: string[]) => {
      if (!workspaceId) {
        return;
      }
      reorderWorkspaceApps(workspaceId, orderedPackages);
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
        router.push(`/picker?workspaceId=${workspaceId}`);
        return;
      }
      const launched = await launchApp(
        app.packageName,
        app.activityName,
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
      showFolderMenu(item.packageName);
    },
    [showFolderMenu]
  );

  const handleRemoveFromWorkspace = useCallback(() => {
    if (!workspaceId || !folderTarget) {
      return;
    }
    const pkg = folderTarget.packageName;
    closeFolderActions();
    removeWorkspaceApp(workspaceId, pkg);
  }, [closeFolderActions, folderTarget, removeWorkspaceApp, workspaceId]);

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

  const canSort = items.length >= 2;

  return (
    <Screen>
      <ScreenHeader
        title={workspace.name}
        onBack={goBack}
        backAccessibilityLabel="Go back to home"
        secondaryActionIcon={canSort ? UI_ICONS.sort : undefined}
        onSecondaryAction={canSort ? openSort : undefined}
        secondaryActionAccessibilityLabel={`Sort ${workspace.name} apps`}
        actionIcon={UI_ICONS.plus}
        onAction={openPicker}
        actionAccessibilityLabel={`Add apps to ${workspace.name}`}
      />

      <View style={[styles.list, { paddingBottom: insets.bottom }]}>
        <AppGrid
          items={items}
          showIcons={settings.showIcons}
          onPressItem={handleLaunch}
          onLongPressItem={handleLongPress}
          onReorder={handleReorder}
          onDragStart={clearFolderMenu}
          activeMenuPackage={folderMenuPackage}
          onPressMenu={openFolderActions}
          emptyMessage="No apps yet. Tap to add."
          onPressEmpty={openPicker}
          paginationKey={workspace.id}
        />
      </View>

      {sortVisible ? (
        <SortSheet
          activeSort={workspace.sortOrder}
          onSelect={handleSelectSort}
          onClose={closeSort}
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
          onRemove={handleRemoveFromWorkspace}
          onClose={closeFolderActions}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  missing: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
});
