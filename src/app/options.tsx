import { useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { OptionsPanel, type WorkspaceOptionItem } from '@/components/options-panel';
import { useWorkspaceFolders } from '@/features/workspaces/workspace-provider';

export default function OptionsScreen() {
  const router = useRouter();
  const workspaces = useWorkspaceFolders();

  const workspaceItems = useMemo<WorkspaceOptionItem[]>(
    () =>
      workspaces.map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        icon: workspace.icon,
        appCount: workspace.appPackages.length,
      })),
    [workspaces]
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
    router.back();
  }, [router]);

  return (
    <OptionsPanel
      workspaces={workspaceItems}
      onAddApps={addApps}
      onCreateWorkspace={createWorkspace}
      onEditWorkspace={editWorkspace}
      onOpenSettings={openSettings}
      onClose={close}
    />
  );
}
