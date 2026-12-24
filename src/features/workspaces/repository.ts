import Storage from 'expo-sqlite/kv-store';

import { DEMO_HOME_APPS, DEMO_WORKSPACES, isDemoMode } from '@/features/demo/demo';
import { DEFAULT_SORT_ORDER, isSortOrder, type SortOrder } from '@/constants/sort';
import {
  DEFAULT_WORKSPACE_ICON,
  isWorkspaceIconId,
  type WorkspaceIconId,
} from '@/constants/workspace-icons';

import type { InstalledApp } from '@modules/numa-space/src/WorkspaceLauncher.types';
import { shortcutItemKey, type ShortcutItem } from '@/constants/launcher-items';

import { Settings, Workspace } from './types';

const KEY_WORKSPACES = 'mw.workspaces.v1';
const KEY_HOME_APPS = 'mw.homeApps.v1';
const KEY_HOME_SORT = 'mw.homeSort.v1';
const KEY_HOME_WORKSPACE_SORT = 'mw.homeWorkspaceSort.v1';
const KEY_ACTIVE_WORKSPACE = 'mw.activeWorkspaceId.v1';
const KEY_SETTINGS = 'mw.settings.v1';
const KEY_ONBOARDED = 'mw.onboarded.v1';
const KEY_SETTINGS_VERSION = 'mw.settingsVersion.v1';
const KEY_INSTALLED_APPS = 'mw.installedApps.v1';
const KEY_SHORTCUT_ITEMS = 'mw.shortcutItems.v1';

// v2 made greyscale the default. v3 hides icons by default — the workspace is a list of names,
// and icons only load when the user asks for them. v4 disables friction by default so All Apps
// opens directly; enabling the gate is the opt-in. Builds before each change persisted the old
// default for every install, so the stored value alone cannot distinguish "user chose this" from
// "never asked".
const SETTINGS_VERSION = 4;

const DEFAULT_SETTINGS: Settings = {
  showIcons: false,
  greyscaleIcons: true,
  disableFriction: true,
};

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createWorkspace(
  name: string,
  icon: WorkspaceIconId = DEFAULT_WORKSPACE_ICON
): Workspace {
  return {
    id: createId(),
    name: name.trim(),
    icon,
    sortOrder: DEFAULT_SORT_ORDER,
    appPackages: [],
    createdAt: Date.now(),
  };
}

function resolveInitialWorkspacesAndHomeApps(
  rawHomeApps: string | null,
  rawWorkspaces: string | null
): { homeApps: string[]; workspaces: Workspace[] } {
  const workspaces = parseWorkspaces(rawWorkspaces);

  if (rawHomeApps !== null) {
    return {
      homeApps: parseStringArray(rawHomeApps),
      workspaces,
    };
  }

  // Builds prior to 1.4.0 seeded a single "Home" workspace instead of storing Home apps directly.
  // Promote that seeded entry into homeApps so upgrading keeps pinned Home apps without turning
  // "Home" into a folder tile on itself.
  const activeId = Storage.getItemSync(KEY_ACTIVE_WORKSPACE);
  const seededHomeIndex = workspaces.findIndex(
    (workspace) => workspace.name === 'Home' && (!activeId || workspace.id === activeId)
  );

  if (seededHomeIndex === -1) {
    return { homeApps: [], workspaces };
  }

  const seededHome = workspaces[seededHomeIndex];
  const remaining = workspaces.filter((_, index) => index !== seededHomeIndex);
  return {
    homeApps: seededHome.appPackages,
    workspaces: remaining,
  };
}

export function readInitialWorkspacesAndHomeApps(): {
  homeApps: string[];
  homeSortOrder: SortOrder;
  homeWorkspaceSortOrder: SortOrder;
  workspaces: Workspace[];
} {
  const rawHomeApps = Storage.getItemSync(KEY_HOME_APPS);
  const rawHomeSort = Storage.getItemSync(KEY_HOME_SORT);
  const rawHomeWorkspaceSort = Storage.getItemSync(KEY_HOME_WORKSPACE_SORT);
  const rawWorkspaces = Storage.getItemSync(KEY_WORKSPACES);

  const homeSortOrder = isSortOrder(rawHomeSort) ? rawHomeSort : DEFAULT_SORT_ORDER;
  const homeWorkspaceSortOrder = isSortOrder(rawHomeWorkspaceSort)
    ? rawHomeWorkspaceSort
    : DEFAULT_SORT_ORDER;
  const { homeApps, workspaces } = resolveInitialWorkspacesAndHomeApps(rawHomeApps, rawWorkspaces);

  // Expo Go only. Seeded whenever storage ends up empty (virgin keys, pre-demo empty arrays, or a
  // cleared preview), so anything created or reordered in the preview persists while deleting
  // everything reseeds on next launch.
  if (isDemoMode && homeApps.length === 0 && workspaces.length === 0) {
    return {
      homeApps: [...DEMO_HOME_APPS],
      homeSortOrder,
      homeWorkspaceSortOrder,
      workspaces: DEMO_WORKSPACES.map((workspace) => ({
        ...workspace,
        appPackages: [...workspace.appPackages],
      })),
    };
  }

  return {
    homeApps,
    homeSortOrder,
    homeWorkspaceSortOrder,
    workspaces,
  };
}

export function writeWorkspaces(workspaces: Workspace[]): void {
  Storage.setItemSync(KEY_WORKSPACES, JSON.stringify(workspaces));
}

export function writeHomeApps(appPackages: string[]): void {
  Storage.setItemSync(KEY_HOME_APPS, JSON.stringify(appPackages));
}

export function writeHomeSortOrder(sortOrder: SortOrder): void {
  Storage.setItemSync(KEY_HOME_SORT, sortOrder);
}

export function writeHomeWorkspaceSortOrder(sortOrder: SortOrder): void {
  Storage.setItemSync(KEY_HOME_WORKSPACE_SORT, sortOrder);
}

export function readSettings(): { settings: Settings; needsInitialWrite: boolean } {
  const versionRaw = Storage.getItemSync(KEY_SETTINGS_VERSION);
  const version = versionRaw ? Number.parseInt(versionRaw, 10) : 1;

  if (!Number.isFinite(version) || version < SETTINGS_VERSION) {
    // A getter must not write: this runs during the first render. The provider's persistence
    // effect writes the migrated defaults once the first frame is up.
    return { settings: DEFAULT_SETTINGS, needsInitialWrite: true };
  }

  const raw = Storage.getItemSync(KEY_SETTINGS);
  if (!raw) {
    return { settings: DEFAULT_SETTINGS, needsInitialWrite: false };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return { settings: DEFAULT_SETTINGS, needsInitialWrite: false };
    }
    const candidate = parsed as Partial<Settings>;
    return {
      settings: {
        showIcons:
          typeof candidate.showIcons === 'boolean'
            ? candidate.showIcons
            : DEFAULT_SETTINGS.showIcons,
        greyscaleIcons:
          typeof candidate.greyscaleIcons === 'boolean'
            ? candidate.greyscaleIcons
            : DEFAULT_SETTINGS.greyscaleIcons,
        disableFriction:
          typeof candidate.disableFriction === 'boolean'
            ? candidate.disableFriction
            : DEFAULT_SETTINGS.disableFriction,
      },
      needsInitialWrite: false,
    };
  } catch {
    return { settings: DEFAULT_SETTINGS, needsInitialWrite: false };
  }
}

export function writeSettings(settings: Settings): void {
  Storage.setItemSync(KEY_SETTINGS, JSON.stringify(settings));
  Storage.setItemSync(KEY_SETTINGS_VERSION, String(SETTINGS_VERSION));
}

export function readOnboarded(): boolean {
  // Demo mode has no launcher role to grant, so start on Home where the preview is visible.
  if (isDemoMode) {
    return true;
  }
  return Storage.getItemSync(KEY_ONBOARDED) === 'true';
}

export function writeOnboarded(value: boolean): void {
  Storage.setItemSync(KEY_ONBOARDED, String(value));
}

export function readCachedInstalledApps(): InstalledApp[] {
  const raw = Storage.getItemSync(KEY_INSTALLED_APPS);
  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const apps: InstalledApp[] = [];
    const seen = new Set<string>();
    for (const value of parsed) {
      const app = normalizeInstalledApp(value);
      if (!app || seen.has(app.packageName)) {
        continue;
      }
      seen.add(app.packageName);
      apps.push(app);
    }
    return apps;
  } catch {
    return [];
  }
}

export function writeCachedInstalledApps(apps: readonly InstalledApp[]): void {
  if (apps.length === 0) {
    return;
  }
  Storage.setItemSync(KEY_INSTALLED_APPS, JSON.stringify(apps));
}

function normalizeInstalledApp(value: unknown): InstalledApp | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const candidate = value as Partial<InstalledApp>;
  if (
    typeof candidate.packageName !== 'string' ||
    candidate.packageName.length === 0 ||
    typeof candidate.activityName !== 'string' ||
    candidate.activityName.length === 0 ||
    typeof candidate.label !== 'string' ||
    candidate.label.length === 0 ||
    typeof candidate.isSystem !== 'boolean'
  ) {
    return null;
  }
  return {
    packageName: candidate.packageName,
    activityName: candidate.activityName,
    label: candidate.label,
    isSystem: candidate.isSystem,
  };
}

export function readShortcutItems(): ShortcutItem[] {
  const raw = Storage.getItemSync(KEY_SHORTCUT_ITEMS);
  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const items: ShortcutItem[] = [];
    const seen = new Set<string>();
    for (const value of parsed) {
      const item = normalizeShortcutItem(value);
      if (!item) {
        continue;
      }
      const key = shortcutItemKey(item.packageName, item.shortcutId);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      items.push(item);
    }
    return items;
  } catch {
    return [];
  }
}

export function writeShortcutItems(items: readonly ShortcutItem[]): void {
  Storage.setItemSync(KEY_SHORTCUT_ITEMS, JSON.stringify(items));
}

function normalizeShortcutItem(value: unknown): ShortcutItem | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const candidate = value as Partial<ShortcutItem>;
  if (
    typeof candidate.packageName !== 'string' ||
    candidate.packageName.length === 0 ||
    typeof candidate.shortcutId !== 'string' ||
    candidate.shortcutId.length === 0 ||
    typeof candidate.label !== 'string' ||
    candidate.label.length === 0
  ) {
    return null;
  }
  return {
    packageName: candidate.packageName,
    shortcutId: candidate.shortcutId,
    label: candidate.label,
  };
}

function parseStringArray(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return [...new Set(parsed.filter((item): item is string => typeof item === 'string'))];
  } catch {
    return [];
  }
}

function parseWorkspaces(raw: string | null): Workspace[] {
  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.reduce<Workspace[]>((acc, item) => {
      const normalized = normalizeWorkspace(item);
      if (normalized) {
        acc.push(normalized);
      }
      return acc;
    }, []);
  } catch {
    return [];
  }
}

function normalizeWorkspace(value: unknown): Workspace | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const candidate = value as Partial<Workspace>;
  if (
    typeof candidate.id !== 'string' ||
    typeof candidate.name !== 'string' ||
    typeof candidate.createdAt !== 'number' ||
    !Array.isArray(candidate.appPackages) ||
    !candidate.appPackages.every((item) => typeof item === 'string')
  ) {
    return null;
  }

  return {
    id: candidate.id,
    name: candidate.name,
    icon: isWorkspaceIconId(candidate.icon) ? candidate.icon : DEFAULT_WORKSPACE_ICON,
    sortOrder: isSortOrder(candidate.sortOrder) ? candidate.sortOrder : DEFAULT_SORT_ORDER,
    appPackages: [...new Set(candidate.appPackages)],
    createdAt: candidate.createdAt,
  };
}
