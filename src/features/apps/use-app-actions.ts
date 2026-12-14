import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  getAppShortcuts,
  launchApp,
  openAppInfo,
  startAppShortcut,
  type AppShortcut,
  type InstalledApp,
} from './launcher';

export type ActionTarget = {
  packageName: string;
  label: string;
  unavailable?: boolean;
};

const EMPTY_SHORTCUTS: AppShortcut[] = [];

export function useAppActions(appsByPackage: Map<string, InstalledApp>) {
  const [menuPackage, setMenuPackage] = useState<string | null>(null);
  const [target, setTarget] = useState<ActionTarget | null>(null);
  const [shortcuts, setShortcuts] = useState<AppShortcut[]>(EMPTY_SHORTCUTS);

  const targetPackage = target && !target.unavailable ? target.packageName : null;

  useEffect(() => {
    if (!targetPackage) {
      return;
    }

    let active = true;
    void getAppShortcuts(targetPackage).then((result) => {
      if (active) {
        setShortcuts(result);
      }
    });

    return () => {
      active = false;
    };
  }, [targetPackage]);

  const showMenuFor = useCallback((packageName: string) => {
    setMenuPackage(packageName);
  }, []);

  const clearMenu = useCallback(() => {
    setMenuPackage(null);
    setTarget(null);
    setShortcuts(EMPTY_SHORTCUTS);
  }, []);

  const openActions = useCallback(
    (item: { packageName: string; label: string | null; unavailable?: boolean }) => {
      if (!item.label) {
        return;
      }
      setShortcuts(EMPTY_SHORTCUTS);
      setTarget({
        packageName: item.packageName,
        label: item.label,
        unavailable: item.unavailable,
      });
    },
    []
  );

  const closeActions = useCallback(() => {
    setTarget(null);
    setShortcuts(EMPTY_SHORTCUTS);
    setMenuPackage(null);
  }, []);

  const openTargetApp = useCallback(async () => {
    if (!target) {
      return;
    }
    const app = appsByPackage.get(target.packageName);
    closeActions();
    if (!app) {
      return;
    }
    await launchApp(app.packageName, app.activityName);
  }, [appsByPackage, closeActions, target]);

  const openTargetShortcut = useCallback(
    async (shortcutId: string) => {
      if (!target) {
        return;
      }
      const pkg = target.packageName;
      closeActions();
      await startAppShortcut(pkg, shortcutId);
    },
    [closeActions, target]
  );

  const openTargetInfo = useCallback(async () => {
    if (!target) {
      return;
    }
    const pkg = target.packageName;
    const activityName = appsByPackage.get(pkg)?.activityName ?? '';
    closeActions();
    await openAppInfo(pkg, activityName);
  }, [appsByPackage, closeActions, target]);

  return useMemo(
    () => ({
      menuPackage,
      target,
      shortcuts,
      showMenuFor,
      clearMenu,
      openActions,
      closeActions,
      openTargetApp,
      openTargetShortcut,
      openTargetInfo,
    }),
    [
      menuPackage,
      target,
      shortcuts,
      showMenuFor,
      clearMenu,
      openActions,
      closeActions,
      openTargetApp,
      openTargetShortcut,
      openTargetInfo,
    ]
  );
}
