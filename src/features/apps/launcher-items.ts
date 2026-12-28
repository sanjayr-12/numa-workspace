import {
  parseShortcutItemKey,
  shortcutItemKey,
  type ShortcutItem,
} from '@/constants/launcher-items';
import { sortPackages, type SortOrder } from '@/constants/sort';

import type { AppShortcut, InstalledApp } from './launcher';

export type ResolvedLauncherItem = {
  key: string;
  packageName: string;
  shortcutId?: string;
  label: string | null;
  available: boolean;
};

export function shortcutItemFromAppShortcut(shortcut: AppShortcut): ShortcutItem {
  return {
    packageName: shortcut.packageName,
    shortcutId: shortcut.id,
    label: shortcut.label,
  };
}

export function buildShortcutItemMap(items: readonly ShortcutItem[]): Map<string, ShortcutItem> {
  return new Map(items.map((item) => [shortcutItemKey(item.packageName, item.shortcutId), item]));
}

export function resolveLauncherItem(
  itemKey: string,
  appsByPackage: ReadonlyMap<string, InstalledApp>,
  shortcutsByKey: ReadonlyMap<string, ShortcutItem>,
  ready: boolean
): ResolvedLauncherItem | null {
  const parsed = parseShortcutItemKey(itemKey);
  if (!parsed) {
    const app = appsByPackage.get(itemKey);
    if (ready && !app) {
      return null;
    }
    return {
      key: itemKey,
      packageName: itemKey,
      label: app?.label ?? null,
      available: app !== undefined,
    };
  }

  const shortcut = shortcutsByKey.get(itemKey);
  const app = appsByPackage.get(parsed.packageName);
  const available = app !== undefined && shortcut !== undefined;
  if (ready && !available) {
    return null;
  }
  return {
    key: itemKey,
    packageName: parsed.packageName,
    shortcutId: parsed.shortcutId,
    label: shortcut?.label ?? app?.label ?? null,
    available,
  };
}

export function resolveLauncherItems(
  itemKeys: readonly string[],
  appsByPackage: ReadonlyMap<string, InstalledApp>,
  shortcutsByKey: ReadonlyMap<string, ShortcutItem>,
  ready: boolean
): ResolvedLauncherItem[] {
  const resolved: ResolvedLauncherItem[] = [];
  for (const itemKey of itemKeys) {
    const item = resolveLauncherItem(itemKey, appsByPackage, shortcutsByKey, ready);
    if (item) {
      resolved.push(item);
    }
  }
  return resolved;
}

export function sortLauncherItems(
  items: readonly ResolvedLauncherItem[],
  sortOrder: SortOrder
): ResolvedLauncherItem[] {
  const byKey = new Map(items.map((item) => [item.key, item]));
  const sortedKeys = sortPackages(
    items.map((item) => item.key),
    sortOrder,
    (key) => {
      const item = byKey.get(key);
      return item?.label ?? item?.packageName ?? key;
    }
  );
  return sortedKeys.flatMap((key) => {
    const item = byKey.get(key);
    return item ? [item] : [];
  });
}

export function isLauncherItemAvailable(
  itemKey: string,
  appsByPackage: ReadonlyMap<string, InstalledApp>,
  shortcutsByKey: ReadonlyMap<string, ShortcutItem>
): boolean {
  const parsed = parseShortcutItemKey(itemKey);
  if (!parsed) {
    return appsByPackage.has(itemKey);
  }
  return appsByPackage.has(parsed.packageName) && shortcutsByKey.has(itemKey);
}
