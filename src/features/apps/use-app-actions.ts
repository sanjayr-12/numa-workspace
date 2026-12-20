import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  getAppShortcuts,
  launchAppOrShortcut,
  openAppInfo,
  startAppShortcut,
  type AppShortcut,
  type InstalledApp,
} from './launcher';

export type ActionTarget = {
  itemId: string;
  packageName: string;
  shortcutId?: string;
  label: string;
  unavailable?: boolean;
};

export type ActionableItem = {
  id?: string;
  itemId?: string;
  packageName: string;
  shortcutId?: string;
  label: string | null;
  unavailable?: boolean;
};

const EMPTY_SHORTCUTS: AppShortcut[] = [];

export function useAppActions(appsByPackage: Map<string, InstalledApp>) {
  const [menuItemId, setMenuItemId] = useState<string | null>(null);
  const [target, setTarget] = useState<ActionTarget | null>(null);
  const [shortcuts, setShortcuts] = useState<AppShortcut[]>(EMPTY_SHORTCUTS);

  const targetPackage =
    target && !target.unavailable && !target.shortcutId ? target.packageName : null;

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

  const showMenuFor = useCallback((itemId: string) => {
    setMenuItemId(itemId);
  }, []);

  const clearMenu = useCallback(() => {
    setMenuItemId(null);
    setTarget(null);
    setShortcuts(EMPTY_SHORTCUTS);
  }, []);

  const openActions = useCallback((item: ActionableItem) => {
    if (!item.label) {
      return;
    }
    setShortcuts(EMPTY_SHORTCUTS);
    setTarget({
      itemId: item.id ?? item.itemId ?? item.packageName,
      packageName: item.packageName,
      shortcutId: item.shortcutId,
      label: item.label,
      unavailable: item.unavailable,
    });
  }, []);

  const closeActions = useCallback(() => {
    setTarget(null);
    setShortcuts(EMPTY_SHORTCUTS);
    setMenuItemId(null);
  }, []);

  const openTargetApp = useCallback(async () => {
    if (!target) {
      return;
    }
    const app = appsByPackage.get(target.packageName);
    const { packageName, shortcutId } = target;
    closeActions();
    if (!shortcutId && !app) {
      return;
    }
    await launchAppOrShortcut(packageName, app?.activityName ?? '', shortcutId);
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
      menuItemId,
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
      menuItemId,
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
