import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppGrid, type AppGridItem } from '@/components/app-grid';
import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useApps } from '@/features/apps/apps-provider';
import { launchApp } from '@/features/apps/launcher';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';

export default function WorkspaceFolderScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ workspaceId?: string }>();

  const { workspaces, setWorkspaceApps, settings } = useWorkspaces();
  const { appsByPackage, ready } = useApps();

  const workspace = workspaces.find((candidate) => candidate.id === params.workspaceId);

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
    router.back();
  }, [router]);

  const openManage = useCallback(() => {
    if (!workspace) {
      return;
    }
    router.push(`/workspace/manage?workspaceId=${workspace.id}`);
  }, [router, workspace]);

  const openPicker = useCallback(() => {
    if (!workspace) {
      return;
    }
    router.push(`/picker?workspaceId=${workspace.id}`);
  }, [router, workspace]);

  const handleLaunch = useCallback(
    async (item: AppGridItem) => {
      if (!workspace) {
        return;
      }
      const app = appsByPackage.get(item.packageName);
      if (!app) {
        router.push(`/workspace/manage?workspaceId=${workspace.id}`);
        return;
      }
      const launched = await launchApp(app.packageName, app.activityName);
      if (!launched) {
        router.push(`/workspace/manage?workspaceId=${workspace.id}`);
      }
    },
    [appsByPackage, router, workspace]
  );

  const handleLongPress = useCallback(
    (item: AppGridItem) => {
      if (!workspace) {
        return;
      }
      setWorkspaceApps(
        workspace.id,
        workspace.appPackages.filter((name) => name !== item.packageName)
      );
    },
    [setWorkspaceApps, workspace]
  );

  if (!workspace) {
    return (
      <Screen>
        <ScreenHeader title="Workspace" actionLabel="Back" onAction={goBack} />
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
        secondaryActionLabel="Edit"
        onSecondaryAction={openManage}
        secondaryActionAccessibilityLabel={`Edit ${workspace.name}`}
        actionLabel="Back"
        onAction={goBack}
        actionAccessibilityLabel="Go back to home"
      />

      <View style={[styles.list, { paddingBottom: insets.bottom }]}>
        <AppGrid
          items={items}
          showIcons={settings.showIcons}
          onPressItem={handleLaunch}
          onLongPressItem={handleLongPress}
          emptyMessage="No apps yet. Tap to add."
          onPressEmpty={openPicker}
          paginationKey={workspace.id}
        />
      </View>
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
