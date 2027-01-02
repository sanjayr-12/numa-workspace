import { useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { backOrHome } from '@/features/preview/navigation';
import { OptionsPanel, type WorkspaceOptionItem } from '@/components/options-panel';
import { PreviewOptions } from '@/features/preview/components/preview-options';
import { useApps } from '@/features/apps/apps-provider';
import { buildShortcutItemMap, resolveLauncherItem } from '@/features/apps/launcher-items';
import { useLayoutExport } from '@/features/workspaces/use-layout-export';
import {
  useWorkspaceFolders,
  useWorkspaceShortcutItems,
} from '@/features/workspaces/workspace-provider';

export default function OptionsScreen() {
  const router = useRouter();
  const workspaces = useWorkspaceFolders();
  const shortcutItems = useWorkspaceShortcutItems();
  const { appsByPackage, ready } = useApps();
  const { exportLayout, canExport, error: layoutError } = useLayoutExport();
  const shortcutsByKey = useMemo(() => buildShortcutItemMap(shortcutItems), [shortcutItems]);

  const workspaceItems = useMemo<WorkspaceOptionItem[]>(
    () =>
      workspaces.map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        icon: workspace.icon,
        appCount: ready
          ? workspace.appPackages.filter(
              (itemKey) =>
                resolveLauncherItem(itemKey, appsByPackage, shortcutsByKey, ready) !== null
            ).length
          : workspace.appPackages.length,
      })),
    [appsByPackage, ready, shortcutsByKey, workspaces]
  );

  const addApps = useCallback(() => {
    router.push('/picker');
  }, [router]);

  const createWorkspace = useCallback(() => {
    router.push('/workspace/new');
  }, [router]);

  const editWorkspace = useCallback(
    (id: string) => {
      router.push(`/workspace/manage?workspaceId=${id}`);
    },
    [router]
  );

  const openSettings = useCallback(() => {
    router.push('/settings');
  }, [router]);

  const close = useCallback(() => {
    backOrHome(router);
  }, [router]);

  const goHome = useCallback(() => {
    if (router.canDismiss()) {
      router.dismissTo('/');
    } else {
      router.replace('/');
    }
  }, [router]);

  const previewFirstRun = useCallback(() => {
    router.push({ pathname: '/onboarding', params: { replay: '1' } });
  }, [router]);

  const openImportLayout = useCallback(() => {
    router.push('/layout/import');
  }, [router]);

  const handleExportLayout = useCallback(() => {
    void exportLayout();
  }, [exportLayout]);

  return (
    <OptionsPanel
      topSection={<PreviewOptions onGoHome={goHome} onPreviewFirstRun={previewFirstRun} />}
      workspaces={workspaceItems}
      onAddApps={addApps}
      onCreateWorkspace={createWorkspace}
      onEditWorkspace={editWorkspace}
      onOpenSettings={openSettings}
      onExportLayout={handleExportLayout}
      onImportLayout={openImportLayout}
      canExportLayout={canExport}
      layoutError={layoutError}
      onClose={close}
    />
  );
}
