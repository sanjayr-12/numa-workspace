import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { useWorkspaces } from '@/features/workspaces/workspace-provider';

import {
  clearIconCache,
  configureIconStore,
  invalidateIconsForPackages,
  setIconVariant,
} from './icon-store';
import {
  addListener,
  clearNativeIconCache,
  getIcons,
  invalidateInstalledApps,
  loadInstalledApps,
  type InstalledApp,
} from './launcher';

type AppsContextValue = {
  apps: InstalledApp[];
  appsByPackage: Map<string, InstalledApp>;
  ready: boolean;
};

function sameInstalledApps(a: readonly InstalledApp[], b: readonly InstalledApp[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i];
    const right = b[i];
    if (
      left.packageName !== right.packageName ||
      left.activityName !== right.activityName ||
      left.label !== right.label ||
      left.isSystem !== right.isSystem
    ) {
      return false;
    }
  }
  return true;
}

const AppsContext = createContext<AppsContextValue | null>(null);

export function AppsProvider({ children }: PropsWithChildren) {
  const { settings, pruneMissingApps } = useWorkspaces();
  const greyscale = settings.greyscaleIcons;

  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [ready, setReady] = useState(false);

  const appStateRef = useRef(AppState.currentState);
  const dirtyPackagesRef = useRef<Set<string> | null>(null);

  // Icons live in an external store keyed per package, so a batch arriving only repaints the
  // rows that were waiting on it instead of re-rendering every consumer of this context.
  useEffect(() => {
    configureIconStore(getIcons);
  }, []);

  useEffect(() => {
    setIconVariant(greyscale);
  }, [greyscale]);

  useEffect(() => {
    let active = true;

    loadInstalledApps().then((result) => {
      if (!active) {
        return;
      }
      setApps(result);
      setReady(true);
      if (result.length > 0) {
        pruneMissingApps(result.map((app) => app.packageName));
      }
    });

    return () => {
      active = false;
    };
  }, [pruneMissingApps]);

  const refresh = useCallback(
    (packages?: readonly string[]) => {
      if (packages && packages.length > 0) {
        invalidateIconsForPackages(packages);
      } else {
        clearIconCache();
        void clearNativeIconCache();
      }

      invalidateInstalledApps();
      void loadInstalledApps().then((next) => {
        setApps((prev) => (sameInstalledApps(prev, next) ? prev : next));
        if (next.length > 0) {
          pruneMissingApps(next.map((app) => app.packageName));
        }
      });
    },
    [pruneMissingApps]
  );

  // Background Play Store updates fire LauncherApps.Callback repeatedly. Deferring the refresh
  // until the launcher actually returns to foreground avoids waking JS or touching icons while idle.
  useEffect(() => {
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
      if (nextState === 'active' && dirtyPackagesRef.current !== null) {
        const batch = [...dirtyPackagesRef.current];
        dirtyPackagesRef.current = null;
        refresh(batch);
      }
    });

    const appsSub = addListener('onAppsChanged', (event) => {
      const packages = event?.packages ?? [];
      if (appStateRef.current !== 'active') {
        const pending = dirtyPackagesRef.current ?? new Set<string>();
        for (const pkg of packages) {
          pending.add(pkg);
        }
        dirtyPackagesRef.current = pending;
        return;
      }
      refresh(packages);
    });

    return () => {
      appStateSub.remove();
      appsSub.remove();
    };
  }, [refresh]);

  const appsByPackage = useMemo(() => new Map(apps.map((app) => [app.packageName, app])), [apps]);

  const value = useMemo<AppsContextValue>(
    () => ({ apps, appsByPackage, ready }),
    [apps, appsByPackage, ready]
  );

  return <AppsContext.Provider value={value}>{children}</AppsContext.Provider>;
}

export function useApps(): AppsContextValue {
  const context = useContext(AppsContext);
  if (!context) {
    throw new Error('useApps must be used within an AppsProvider');
  }
  return context;
}
