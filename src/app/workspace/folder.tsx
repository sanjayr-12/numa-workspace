import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppActionsSheet } from '@/components/app-actions-sheet';
import { AppGrid, type AppGridItem } from '@/components/app-grid';
import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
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

  const { workspaces, removeWorkspaceApp, settings } = useWorkspaces();
  const { appsByPackage, ready } = useApps();

  const workspace = workspaces.find((candidate) => candidate.id === params.workspaceId);
  const workspaceId = workspace?.id;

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
      if (folderMenuPackage !== null && !folderTarget) {
        clearFolderMenu();
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [clearFolderMenu, folderMenuPackage, folderTarget]);

  useFocusEffect(
    useCallback(() => {
      clearFolderMenu();
    }, [clearFolderMenu])
  );

  const items = useMemo<AppGridItem[]>(() => {
    if (!workspace) {
      return [];
    }
    return workspace.appPackages.map((packageName) => {
      const app = appsByPackage.get(packageName);
      const label = app ? app.label : ready ? packageName : null;
      return {
        packageName,
        label,
        unavailable: ready && !app,
      };
    });
  }, [workspace, appsByPackage, ready]);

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

  const handleLaunch = useCallback(
    async (item: AppGridItem) => {
      if (!workspaceId) {
        return;
      }
      clearFolderMenu();
      const app = appsByPackage.get(item.packageName);
      if (!app) {
        router.push(`/picker?workspaceId=${workspaceId}`);
        return;
      }
      const launched = await launchApp(app.packageName, app.activityName);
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

  return (
    <Screen>
      <ScreenHeader
        title={workspace.name}
        onBack={goBack}
        backAccessibilityLabel="Go back to home"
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
          activeMenuPackage={folderMenuPackage}
          onPressMenu={openFolderActions}
          emptyMessage="No apps yet. Tap to add."
          onPressEmpty={openPicker}
          paginationKey={workspace.id}
        />
      </View>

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
