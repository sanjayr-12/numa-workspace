import {
  parseShortcutItemKey,
  shortcutItemKey,
  type ShortcutItem,
} from '@/constants/launcher-items';
import { isSortOrder } from '@/constants/sort';
import { isWorkspaceIconId, type WorkspaceIconId } from '@/constants/workspace-icons';

import {
  isValidLayoutItemKey,
  isValidWorkspaceName,
  type LayoutFileApp,
  type LayoutFileData,
  type LayoutFileShortcut,
} from './layout-file';
import type { ImportedLayout, Workspace } from './types';
import { createWorkspaceId } from './workspace-id';

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export type AppLabelLookup = ReadonlyMap<string, { label: string }>;

export type LayoutImportSummary = {
  home: { total: number; available: number; labels: string[] };
  workspaces: {
    id: string;
    name: string;
    icon: WorkspaceIconId;
    totalApps: number;
    availableApps: number;
    labels: string[];
  }[];
  totalApps: number;
  availableApps: number;
  missingApps: number;
};

type PrepareOptions = {
  createId?: () => string;
  now?: number;
};

function isValidLabel(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 120 &&
    value.trim() === value &&
    !CONTROL_CHARS.test(value)
  );
}

function isValidShortcutMetadata(value: unknown): value is LayoutFileShortcut {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Partial<LayoutFileShortcut>;
  return (
    typeof candidate.packageName === 'string' &&
    candidate.packageName.length > 0 &&
    !candidate.packageName.includes(':') &&
    !/\s/.test(candidate.packageName) &&
    typeof candidate.shortcutId === 'string' &&
    candidate.shortcutId.length > 0 &&
    candidate.shortcutId.length <= 255 &&
    !CONTROL_CHARS.test(candidate.shortcutId) &&
    isValidLabel(candidate.label)
  );
}

function referencedShortcutKeys(layout: ImportedLayout): Set<string> {
  const keys = new Set<string>();
  const add = (itemKey: string) => {
    if (parseShortcutItemKey(itemKey)) {
      keys.add(itemKey);
    }
  };
  layout.homeApps.forEach(add);
  for (const workspace of layout.workspaces) {
    workspace.appPackages.forEach(add);
  }
  return keys;
}

export function isValidImportedLayout(layout: ImportedLayout): boolean {
  if (
    !Array.isArray(layout.homeApps) ||
    !Array.isArray(layout.workspaces) ||
    !Array.isArray(layout.shortcutItems) ||
    !isSortOrder(layout.homeSortOrder) ||
    !isSortOrder(layout.homeWorkspaceSortOrder)
  ) {
    return false;
  }
  if (layout.homeApps.length === 0 && layout.workspaces.length === 0) {
    return false;
  }
  if (
    layout.homeApps.some((key) => !isValidLayoutItemKey(key)) ||
    new Set(layout.homeApps).size !== layout.homeApps.length
  ) {
    return false;
  }

  const workspaceIds = new Set<string>();
  for (const workspace of layout.workspaces) {
    if (
      !isValidWorkspaceName(workspace.name) ||
      !isWorkspaceIconId(workspace.icon) ||
      !isSortOrder(workspace.sortOrder) ||
      typeof workspace.id !== 'string' ||
      workspace.id.length === 0 ||
      workspaceIds.has(workspace.id) ||
      typeof workspace.createdAt !== 'number' ||
      !Number.isFinite(workspace.createdAt) ||
      !Array.isArray(workspace.appPackages) ||
      workspace.appPackages.some((key) => !isValidLayoutItemKey(key)) ||
      new Set(workspace.appPackages).size !== workspace.appPackages.length
    ) {
      return false;
    }
    workspaceIds.add(workspace.id);
  }

  const metadataKeys = new Set<string>();
  for (const item of layout.shortcutItems) {
    if (!isValidShortcutMetadata(item)) {
      return false;
    }
    const key = shortcutItemKey(item.packageName, item.shortcutId);
    if (metadataKeys.has(key)) {
      return false;
    }
    metadataKeys.add(key);
  }
  const referenced = referencedShortcutKeys(layout);
  if (referenced.size !== metadataKeys.size) {
    return false;
  }
  for (const key of referenced) {
    if (!metadataKeys.has(key)) {
      return false;
    }
  }
  return true;
}

function nextWorkspaceId(used: Set<string>, createId: () => string): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = createId();
    if (candidate && !used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  const base = createId() || 'workspace';
  let candidate = base;
  let suffix = 1;
  while (used.has(candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

function referencedShortcutSet(
  homeApps: readonly string[],
  workspaces: readonly { appPackages: readonly string[] }[]
): Set<string> {
  const keys = new Set<string>();
  const add = (itemKey: string) => {
    if (parseShortcutItemKey(itemKey)) {
      keys.add(itemKey);
    }
  };
  homeApps.forEach(add);
  for (const workspace of workspaces) {
    workspace.appPackages.forEach(add);
  }
  return keys;
}

export function prepareImportedLayout(
  file: LayoutFileData,
  options: PrepareOptions = {}
): ImportedLayout {
  const createId = options.createId ?? createWorkspaceId;
  const now = options.now ?? Date.now();
  const usedIds = new Set<string>();

  const workspaces: Workspace[] = file.layout.workspaces.map((workspace, index) => ({
    id: nextWorkspaceId(usedIds, createId),
    name: workspace.name,
    icon: workspace.icon,
    sortOrder: workspace.sortOrder,
    appPackages: [...workspace.apps],
    createdAt: workspace.createdAt ?? Math.max(0, now - index),
  }));

  const homeApps = [...file.layout.homeApps];
  const referenced = referencedShortcutSet(homeApps, workspaces);
  const shortcutsByKey = new Map(
    file.layout.shortcuts.map((shortcut) => [
      shortcutItemKey(shortcut.packageName, shortcut.shortcutId),
      shortcut,
    ])
  );
  const shortcutItems: ShortcutItem[] = [...referenced].flatMap((key) => {
    const shortcut = shortcutsByKey.get(key);
    return shortcut
      ? [
          {
            packageName: shortcut.packageName,
            shortcutId: shortcut.shortcutId,
            label: shortcut.label,
          },
        ]
      : [];
  });

  return {
    homeApps,
    homeSortOrder: file.layout.homeSortOrder,
    homeWorkspaceSortOrder: file.layout.homeWorkspaceSortOrder,
    workspaces,
    shortcutItems,
  };
}

export function summarizeImportedLayout(
  layout: ImportedLayout,
  appsByPackage: AppLabelLookup,
  fileApps: readonly LayoutFileApp[] = []
): LayoutImportSummary {
  const fileLabels = new Map(fileApps.map((app) => [app.packageName, app.label]));
  const shortcutsByKey = new Map(
    layout.shortcutItems.map((item) => [shortcutItemKey(item.packageName, item.shortcutId), item])
  );

  const labelFor = (itemKey: string): string => {
    const parsed = parseShortcutItemKey(itemKey);
    if (parsed) {
      const shortcut = shortcutsByKey.get(itemKey);
      if (shortcut) {
        return shortcut.label;
      }
      return (
        appsByPackage.get(parsed.packageName)?.label ??
        fileLabels.get(parsed.packageName) ??
        parsed.packageName
      );
    }
    return appsByPackage.get(itemKey)?.label ?? fileLabels.get(itemKey) ?? itemKey;
  };

  const isAvailable = (itemKey: string): boolean => {
    const parsed = parseShortcutItemKey(itemKey);
    if (parsed) {
      return appsByPackage.has(parsed.packageName) && shortcutsByKey.has(itemKey);
    }
    return appsByPackage.has(itemKey);
  };

  const summarizeKeys = (keys: readonly string[]) => {
    const labels: string[] = [];
    for (const key of keys) {
      if (isAvailable(key)) {
        labels.push(labelFor(key));
      }
    }
    return { total: keys.length, available: labels.length, labels };
  };

  const home = summarizeKeys(layout.homeApps);
  const workspaces = layout.workspaces.map((workspace) => {
    const summary = summarizeKeys(workspace.appPackages);
    return {
      id: workspace.id,
      name: workspace.name,
      icon: workspace.icon,
      totalApps: summary.total,
      availableApps: summary.available,
      labels: summary.labels,
    };
  });
  const totalApps = home.total + workspaces.reduce((sum, item) => sum + item.totalApps, 0);
  const availableApps =
    home.available + workspaces.reduce((sum, item) => sum + item.availableApps, 0);

  return {
    home,
    workspaces,
    totalApps,
    availableApps,
    missingApps: totalApps - availableApps,
  };
}
