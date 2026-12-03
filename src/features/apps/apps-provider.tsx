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

import { useWorkspaces } from '@/features/workspaces/workspace-provider';

import { getIcons, loadInstalledApps, type InstalledApp } from './launcher';

const ICON_BATCH_SIZE = 40;
const EMPTY_ICONS: Record<string, string> = {};

type AppsContextValue = {
  apps: InstalledApp[];
  appsByPackage: Map<string, InstalledApp>;
  loading: boolean;
  ready: boolean;
  getIcon: (packageName: string) => string | undefined;
  ensureIcons: (packageNames: string[]) => void;
  refresh: () => void;
};

const AppsContext = createContext<AppsContextValue | null>(null);

export function AppsProvider({ children }: PropsWithChildren) {
  const { settings } = useWorkspaces();
  const greyscale = settings.greyscaleIcons;

  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);

  // Keyed by greyscale variant so switching appearance drops the old cache without an effect.
  const [iconCache, setIconCache] = useState<Record<string, Record<string, string>>>({});

  const requested = useRef(new Map<string, Set<string>>());

  const requestedForVariant = useCallback((key: string) => {
    let set = requested.current.get(key);
    if (!set) {
      set = new Set<string>();
      requested.current.set(key, set);
    }
    return set;
  }, []);

  useEffect(() => {
    let active = true;

    loadInstalledApps()
      .then((result) => {
        if (!active) {
          return;
        }
        setApps(result);
        setReady(true);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const variant = greyscale ? 'g' : 'c';
  const icons = iconCache[variant] ?? EMPTY_ICONS;

  const ensureIcons = useCallback(
    (packageNames: string[]) => {
      const pending = requestedForVariant(variant);

      const missing = packageNames.filter((name) => !pending.has(name));
      if (missing.length === 0) {
        return;
      }

      for (const name of missing) {
        pending.add(name);
      }

      for (let index = 0; index < missing.length; index += ICON_BATCH_SIZE) {
        const batch = missing.slice(index, index + ICON_BATCH_SIZE);
        getIcons(batch, greyscale)
          .then((result) => {
            setIconCache((current) => ({
              ...current,
              [variant]: { ...(current[variant] ?? {}), ...result },
            }));
          })
          .catch((error) => {
            console.warn('Unable to load app icons', error);
            for (const name of batch) {
              pending.delete(name);
            }
          });
      }
    },
    [greyscale, requestedForVariant, variant]
  );

  const getIcon = useCallback(
    (packageName: string) => icons[packageName],
    [icons]
  );

  const refresh = useCallback(() => {
    requested.current.clear();
    setIconCache({});
    setLoading(true);
    loadInstalledApps()
      .then(setApps)
      .finally(() => setLoading(false));
  }, []);

  const appsByPackage = useMemo(
    () => new Map(apps.map((app) => [app.packageName, app])),
    [apps]
  );

  const value = useMemo<AppsContextValue>(
    () => ({ apps, appsByPackage, loading, ready, getIcon, ensureIcons, refresh }),
    [apps, appsByPackage, loading, ready, getIcon, ensureIcons, refresh]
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
