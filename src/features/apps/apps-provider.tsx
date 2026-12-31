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

import {
  readCachedInstalledApps,
  writeCachedInstalledApps,
} from '@/features/workspaces/repository';
import { useWorkspaceSettings } from '@/features/workspaces/workspace-provider';

import {
  clearIconCache,
  configureIconStore,
  invalidateIconsForPackages,
  setIconLoadingActive,
  setIconVariant,
} from '@/hooks/icon-store';
import {
  addListener,
  clearNativeIconCache,
  getIcons,
  invalidateInstalledApps,
  isNativeAvailable,
  loadInstalledApps,
  type InstalledApp,
} from './launcher';

type AppsContextValue = {
  apps: InstalledApp[];
  appsByPackage: Map<string, InstalledApp>;
  ready: boolean;
};

const STARTUP_RETRY_DELAYS_MS = [250, 750] as const;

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
      left.isSystem !== right.isSystem ||
      (left.applicationCategory ?? null) !== (right.applicationCategory ?? null)
    ) {
      return false;
    }
  }
  return true;
}

const AppsContext = createContext<AppsContextValue | null>(null);

export function AppsProvider({ children }: PropsWithChildren) {
  const settings = useWorkspaceSettings();
  const greyscale = settings.greyscaleIcons;

  const [apps, setApps] = useState<InstalledApp[]>(readCachedInstalledApps);
  const [ready, setReady] = useState(() => apps.length > 0);

  const appsRef = useRef(apps);
  const appStateRef = useRef(AppState.currentState);
  const dirtyPackagesRef = useRef<Set<string> | null>(null);
  const pendingFullRefreshRef = useRef(false);
  const scanGenerationRef = useRef(0);
  const cancelStartupRetriesRef = useRef<(() => void) | null>(null);

  const applyInstalledApps = useCallback((next: InstalledApp[]) => {
    if (next.length === 0) {
      return;
    }
    setReady(true);
    if (sameInstalledApps(appsRef.current, next)) {
      return;
    }
    appsRef.current = next;
    writeCachedInstalledApps(next);
    setApps(next);
  }, []);

  // Icons live in an external store keyed per package, so a batch arriving only repaints the
  // rows that were waiting on it instead of re-rendering every consumer of this context.
  useEffect(() => {
    configureIconStore(getIcons);
  }, []);

  useEffect(() => {
    setIconVariant(greyscale);
  }, [greyscale]);

  useEffect(() => {
    if (!isNativeAvailable) {
      return;
    }

    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let retryIndex = 0;

    const cancelRetry = () => {
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
    };
    cancelStartupRetriesRef.current = cancelRetry;

    const load = async () => {
      retryTimer = null;
      const generation = scanGenerationRef.current + 1;
      scanGenerationRef.current = generation;
      const result = await loadInstalledApps();
      if (!active || generation !== scanGenerationRef.current) {
        return;
      }
      if (result.length > 0) {
        applyInstalledApps(result);
        return;
      }
      if (retryIndex < STARTUP_RETRY_DELAYS_MS.length) {
        const delay = STARTUP_RETRY_DELAYS_MS[retryIndex];
        retryIndex += 1;
        retryTimer = setTimeout(() => {
          void load();
        }, delay);
      }
    };

    void load();

    return () => {
      active = false;
      cancelRetry();
      if (cancelStartupRetriesRef.current === cancelRetry) {
        cancelStartupRetriesRef.current = null;
      }
    };
  }, [applyInstalledApps]);

  const reloadApps = useCallback(() => {
    cancelStartupRetriesRef.current?.();
    const generation = scanGenerationRef.current + 1;
    scanGenerationRef.current = generation;
    invalidateInstalledApps();
    void loadInstalledApps().then((result) => {
      if (generation !== scanGenerationRef.current) {
        return;
      }
      applyInstalledApps(result);
    });
  }, [applyInstalledApps]);

  const refresh = useCallback(
    (packages?: readonly string[]) => {
      if (packages && packages.length > 0) {
        invalidateIconsForPackages(packages);
      } else {
        void clearNativeIconCache().then(clearIconCache);
      }

      reloadApps();
    },
    [reloadApps]
  );

  // Background Play Store updates fire LauncherApps.Callback repeatedly. Deferring the refresh
  // until the launcher actually returns to foreground avoids waking JS or touching icons while idle.
  useEffect(() => {
    appStateRef.current = AppState.currentState;
    setIconLoadingActive(appStateRef.current === 'active');
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      appStateRef.current = nextState;
      setIconLoadingActive(nextState === 'active');
      if (nextState !== 'active') {
        return;
      }
      const pendingFullRefresh = pendingFullRefreshRef.current;
      const dirty = dirtyPackagesRef.current;
      pendingFullRefreshRef.current = false;
      dirtyPackagesRef.current = null;
      if (pendingFullRefresh) {
        refresh();
      } else if (dirty !== null) {
        refresh([...dirty]);
      } else if (appsRef.current.length === 0) {
        reloadApps();
      }
    });

    const appsSub = addListener('onAppsChanged', (event) => {
      const packages = event?.packages ?? [];
      if (appStateRef.current !== 'active') {
        if (packages.length === 0) {
          pendingFullRefreshRef.current = true;
          dirtyPackagesRef.current = null;
          return;
        }
        if (pendingFullRefreshRef.current) {
          return;
        }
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
      setIconLoadingActive(false);
      appStateSub.remove();
      appsSub.remove();
    };
  }, [refresh, reloadApps]);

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
