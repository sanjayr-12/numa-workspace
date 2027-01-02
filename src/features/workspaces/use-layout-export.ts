import { useCallback, useRef, useState } from 'react';

import { useApps } from '@/features/apps/apps-provider';
import { getAppVersion } from '@/features/updates/app-version';

import { buildLayoutFile, serializeLayoutFile } from './layout-file';
import { shareLayoutText } from './layout-file-access';
import {
  useWorkspaceFolders,
  useWorkspaceHome,
  useWorkspaceShortcutItems,
} from './workspace-provider';

export type LayoutExportController = {
  exportLayout: () => Promise<void>;
  canExport: boolean;
  error: string | null;
};

export function useLayoutExport(): LayoutExportController {
  const { homeApps, homeSortOrder, homeWorkspaceSortOrder } = useWorkspaceHome();
  const workspaces = useWorkspaceFolders();
  const shortcutItems = useWorkspaceShortcutItems();
  const { apps } = useApps();
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const canExport = homeApps.length > 0 || workspaces.length > 0;

  const exportLayout = useCallback(async () => {
    if (busyRef.current || !canExport) {
      return;
    }
    busyRef.current = true;
    setError(null);
    try {
      const appLabels = new Map(apps.map((app) => [app.packageName, app.label]));
      const file = buildLayoutFile({
        homeApps,
        homeSortOrder,
        homeWorkspaceSortOrder,
        workspaces,
        shortcutItems,
        appLabels,
        appVersion: getAppVersion(),
      });
      const result = await shareLayoutText(serializeLayoutFile(file));
      if (!result.ok) {
        setError(
          result.reason === 'unavailable'
            ? 'Sharing is not available on this device.'
            : 'Unable to share the layout file.'
        );
      }
    } finally {
      busyRef.current = false;
    }
  }, [apps, canExport, homeApps, homeSortOrder, homeWorkspaceSortOrder, shortcutItems, workspaces]);

  return { exportLayout, canExport, error };
}
