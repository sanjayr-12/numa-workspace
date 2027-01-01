import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { backOrHome } from '@/features/preview/navigation';
import { InstalledAppList } from '@/components/installed-app-list';
import { Screen, ScreenHeader } from '@/components/screen';
import { parseShortcutItemKey } from '@/constants/launcher-items';
import { useApps } from '@/features/apps/apps-provider';
import {
  useWorkspaceActions,
  useWorkspaceFolders,
  useWorkspaceHome,
} from '@/features/workspaces/workspace-provider';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';

export default function PickerScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const keyboardHeight = useKeyboardHeight();
  const params = useLocalSearchParams<{ workspaceId?: string }>();
  const { homeApps } = useWorkspaceHome();
  const workspaces = useWorkspaceFolders();
  const { setHomeApps, setWorkspaceApps } = useWorkspaceActions();
  const { apps } = useApps();

  const workspace = params.workspaceId
    ? workspaces.find((candidate) => candidate.id === params.workspaceId)
    : undefined;
  const initialPackages = useMemo(
    () => (params.workspaceId ? (workspace?.appPackages ?? []) : homeApps),
    [homeApps, params.workspaceId, workspace]
  );

  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialPackages));
  const selectedAppCount = useMemo(
    () => [...selected].filter((itemKey) => parseShortcutItemKey(itemKey) === null).length,
    [selected]
  );

  const toggle = useCallback((packageName: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(packageName)) {
        next.delete(packageName);
      } else {
        next.add(packageName);
      }
      return next;
    });
  }, []);

  const confirm = useCallback(() => {
    if (params.workspaceId && !workspace) {
      backOrHome(router);
      return;
    }

    // The selection already includes saved shortcuts and packages that are temporarily uninstalled.
    const nextPackages = [...selected];

    if (workspace) {
      setWorkspaceApps(workspace.id, nextPackages);
    } else {
      setHomeApps(nextPackages);
    }
    backOrHome(router);
  }, [params.workspaceId, router, selected, setHomeApps, setWorkspaceApps, workspace]);

  return (
    <Screen>
      <ScreenHeader
        title={workspace ? workspace.name : 'Add apps'}
        onBack={() => backOrHome(router)}
        backAccessibilityLabel="Go back"
        actionLabel={selectedAppCount === 0 ? 'Done' : `Add ${selectedAppCount}`}
        onAction={confirm}
        actionAccessibilityLabel={`Save selection, ${selectedAppCount} apps`}
      />

      <InstalledAppList
        apps={apps}
        selected={selected}
        onToggle={toggle}
        safeBottomInset={insets.bottom + keyboardHeight}
      />
    </Screen>
  );
}
