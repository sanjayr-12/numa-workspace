import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { useWorkspaces } from '@/features/workspaces/workspace-provider';

import { clearIconCache, configureIconStore, setIconVariant } from './icon-store';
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

const AppsContext = createContext<AppsContextValue | null>(null);

export function AppsProvider({ children }: PropsWithChildren) {
  const { settings } = useWorkspaces();
  const greyscale = settings.greyscaleIcons;

  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [ready, setReady] = useState(false);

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
    });

    return () => {
      active = false;
    };
  }, []);

  const refresh = useCallback(() => {
    clearIconCache();
    invalidateInstalledApps();
    void clearNativeIconCache();
    loadInstalledApps().then(setApps);
  }, []);

  // Push, not poll: the native side watches LauncherApps for package changes, so an install or
  // uninstall refreshes the grid without any timer.
  useEffect(() => {
    const subscription = addListener('onAppsChanged', refresh);
    return () => subscription.remove();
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
