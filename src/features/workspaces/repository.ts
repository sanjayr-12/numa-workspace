import { Storage } from './storage';

import { DEMO_HOME_APPS, DEMO_WORKSPACES } from '@/features/preview/fixtures';
import { isDemoMode } from '@/features/preview/environment';
import { DEFAULT_SORT_ORDER, isSortOrder, type SortOrder } from '@/constants/sort';
import {
  DEFAULT_WORKSPACE_ICON,
  isWorkspaceIconId,
  type WorkspaceIconId,
} from '@/constants/workspace-icons';

import type { AppCategory, InstalledApp } from '@modules/numa-space/src/WorkspaceLauncher.types';
import { shortcutItemKey, type ShortcutItem } from '@/constants/launcher-items';

import { Settings, Workspace } from './types';
import { createWorkspaceId } from './workspace-id';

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
const KEY_SETUP_COMPLETE = 'mw.setup.v1';
const KEY_DEMO_INITIALIZED = 'mw.demoInitialized.v1';

// v2 made greyscale the default. v3 hides icons by default — the workspace is a list of names,
// and icons only load when the user asks for them. v4 disables friction by default so All Apps
// opens directly; enabling the gate is the opt-in. Builds before each change persisted the old
// default for every install, so the stored value alone cannot distinguish "user chose this" from
// "never asked". v6 restores monochrome workspace icons while retaining the accent style as opt-in.
const SETTINGS_VERSION = 6;

const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  showIcons: false,
  greyscaleIcons: true,
  iconStyle: 'monochrome',
  disableFriction: true,
};

export function createWorkspace(
  name: string,
  icon: WorkspaceIconId = DEFAULT_WORKSPACE_ICON
): Workspace {
  return {
    id: createWorkspaceId(),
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

function parseInitialPlacement(
  rawHomeApps: string | null,
  rawHomeSort: string | null,
  rawHomeWorkspaceSort: string | null,
  rawWorkspaces: string | null
): {
  homeApps: string[];
  homeSortOrder: SortOrder;
  homeWorkspaceSortOrder: SortOrder;
  workspaces: Workspace[];
} {
  const homeSortOrder = isSortOrder(rawHomeSort) ? rawHomeSort : DEFAULT_SORT_ORDER;
  const homeWorkspaceSortOrder = isSortOrder(rawHomeWorkspaceSort)
    ? rawHomeWorkspaceSort
    : DEFAULT_SORT_ORDER;
  const { homeApps, workspaces } = resolveInitialWorkspacesAndHomeApps(rawHomeApps, rawWorkspaces);

  return {
    homeApps,
    homeSortOrder,
    homeWorkspaceSortOrder,
    workspaces,
  };
}

export function readInitialWorkspacesAndHomeApps(): {
  homeApps: string[];
  homeSortOrder: SortOrder;
  homeWorkspaceSortOrder: SortOrder;
  workspaces: Workspace[];
} {
  return parseInitialPlacement(
    Storage.getItemSync(KEY_HOME_APPS),
    Storage.getItemSync(KEY_HOME_SORT),
    Storage.getItemSync(KEY_HOME_WORKSPACE_SORT),
    Storage.getItemSync(KEY_WORKSPACES)
  );
}

export type InitialWorkspaceState = {
  homeApps: string[];
  homeSortOrder: SortOrder;
  homeWorkspaceSortOrder: SortOrder;
  workspaces: Workspace[];
  shortcutItems: ShortcutItem[];
  settings: Settings;
  needsInitialWrite: boolean;
  onboarded: boolean;
  setupComplete: boolean;
};

export function readInitialWorkspaceState(): InitialWorkspaceState {
  const rawHomeApps = Storage.getItemSync(KEY_HOME_APPS);
  const rawHomeSort = Storage.getItemSync(KEY_HOME_SORT);
  const rawHomeWorkspaceSort = Storage.getItemSync(KEY_HOME_WORKSPACE_SORT);
  const rawWorkspaces = Storage.getItemSync(KEY_WORKSPACES);
  const rawSettingsVersion = Storage.getItemSync(KEY_SETTINGS_VERSION);
  const rawSettings = shouldReadStoredSettings(rawSettingsVersion)
    ? Storage.getItemSync(KEY_SETTINGS)
    : null;
  const rawOnboarded = Storage.getItemSync(KEY_ONBOARDED);
  const rawDemoInitialized =
    isDemoMode && rawOnboarded !== 'true' ? Storage.getItemSync(KEY_DEMO_INITIALIZED) : null;
  const rawShortcuts = Storage.getItemSync(KEY_SHORTCUT_ITEMS);
  const rawSetupComplete = Storage.getItemSync(KEY_SETUP_COMPLETE);

  const placement = parseInitialPlacement(
    rawHomeApps,
    rawHomeSort,
    rawHomeWorkspaceSort,
    rawWorkspaces
  );
  const settingsState = parseSettings(rawSettingsVersion, rawSettings);

  return {
    ...placement,
    shortcutItems: parseShortcutItems(rawShortcuts),
    settings: settingsState.settings,
    needsInitialWrite: settingsState.needsInitialWrite,
    onboarded: parseOnboarded(rawOnboarded, rawDemoInitialized),
    setupComplete: parseSetupComplete(rawSetupComplete, rawHomeApps, rawWorkspaces),
  };
}

const APP_CATEGORIES = new Set<AppCategory>([
  'game',
  'audio',
  'video',
  'image',
  'social',
  'news',
  'maps',
  'productivity',
  'accessibility',
]);

export type LayoutSnapshot = {
  homeApps: string[];
  workspaces: Workspace[];
};

function cloneDemoWorkspaces(): Workspace[] {
  return DEMO_WORKSPACES.map((workspace) => ({
    ...workspace,
    appPackages: [...workspace.appPackages],
  }));
}

export function readDemoLayout(): LayoutSnapshot {
  return {
    homeApps: [...DEMO_HOME_APPS],
    workspaces: cloneDemoWorkspaces(),
  };
}

function parseSetupComplete(
  saved: string | null,
  rawHomeApps: string | null,
  rawWorkspaces: string | null
): boolean {
  if (saved === 'true') {
    return true;
  }
  if (saved === 'false') {
    return false;
  }
  // Installs from before setup tracking already chose a layout, even if it is empty.
  return rawHomeApps !== null || rawWorkspaces !== null;
}

export function readSetupComplete(): boolean {
  const saved = Storage.getItemSync(KEY_SETUP_COMPLETE);
  if (saved === 'true') {
    return true;
  }
  if (saved === 'false') {
    return false;
  }
  // Installs from before setup tracking already chose a layout, even if it is empty.
  return (
    Storage.getItemSync(KEY_HOME_APPS) !== null || Storage.getItemSync(KEY_WORKSPACES) !== null
  );
}

export function writeSetupComplete(value: boolean): void {
  Storage.setItemSync(KEY_SETUP_COMPLETE, String(value));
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

function shouldReadStoredSettings(versionRaw: string | null): boolean {
  const version = versionRaw ? Number.parseInt(versionRaw, 10) : 1;
  return Number.isFinite(version) && version >= 4;
}

function parseSettings(
  versionRaw: string | null,
  raw: string | null
): { settings: Settings; needsInitialWrite: boolean } {
  const version = versionRaw ? Number.parseInt(versionRaw, 10) : 1;

  if (!Number.isFinite(version) || version < 4) {
    // A getter must not write: this runs during the first render. The provider's persistence
    // effect writes the migrated defaults once the first frame is up.
    return { settings: DEFAULT_SETTINGS, needsInitialWrite: true };
  }

  // Later versions add presentation preferences without resetting earlier choices.
  const needsInitialWrite = version < SETTINGS_VERSION;
  if (!raw) {
    return { settings: DEFAULT_SETTINGS, needsInitialWrite };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return { settings: DEFAULT_SETTINGS, needsInitialWrite };
    }
    const candidate = parsed as Partial<Settings>;
    return {
      settings: {
        theme:
          candidate.theme === 'light' || candidate.theme === 'midnight'
            ? candidate.theme
            : DEFAULT_SETTINGS.theme,
        showIcons:
          typeof candidate.showIcons === 'boolean'
            ? candidate.showIcons
            : DEFAULT_SETTINGS.showIcons,
        greyscaleIcons:
          typeof candidate.greyscaleIcons === 'boolean'
            ? candidate.greyscaleIcons
            : DEFAULT_SETTINGS.greyscaleIcons,
        iconStyle: candidate.iconStyle === 'accent' ? 'accent' : DEFAULT_SETTINGS.iconStyle,
        disableFriction:
          typeof candidate.disableFriction === 'boolean'
            ? candidate.disableFriction
            : DEFAULT_SETTINGS.disableFriction,
      },
      needsInitialWrite,
    };
  } catch {
    return { settings: DEFAULT_SETTINGS, needsInitialWrite };
  }
}

export function readSettings(): { settings: Settings; needsInitialWrite: boolean } {
  const versionRaw = Storage.getItemSync(KEY_SETTINGS_VERSION);
  if (!shouldReadStoredSettings(versionRaw)) {
    return { settings: DEFAULT_SETTINGS, needsInitialWrite: true };
  }
  return parseSettings(versionRaw, Storage.getItemSync(KEY_SETTINGS));
}

export function writeSettings(settings: Settings): void {
  Storage.setItemSync(KEY_SETTINGS, JSON.stringify(settings));
  Storage.setItemSync(KEY_SETTINGS_VERSION, String(SETTINGS_VERSION));
}

function parseOnboarded(rawOnboarded: string | null, rawDemoInitialized: string | null): boolean {
  return rawOnboarded === 'true' || (isDemoMode && rawDemoInitialized === 'true');
}

export function readOnboarded(): boolean {
  const rawOnboarded = Storage.getItemSync(KEY_ONBOARDED);
  if (rawOnboarded === 'true') {
    return true;
  }
  return isDemoMode && Storage.getItemSync(KEY_DEMO_INITIALIZED) === 'true';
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
  void Storage.setItemAsync(KEY_INSTALLED_APPS, JSON.stringify(apps)).catch((error) => {
    console.warn('Unable to persist the installed app cache', error);
  });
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
  const app: InstalledApp = {
    packageName: candidate.packageName,
    activityName: candidate.activityName,
    label: candidate.label,
    isSystem: candidate.isSystem,
  };
  if (
    typeof candidate.applicationCategory === 'string' &&
    APP_CATEGORIES.has(candidate.applicationCategory as AppCategory)
  ) {
    app.applicationCategory = candidate.applicationCategory as AppCategory;
  }
  return app;
}

function parseShortcutItems(raw: string | null): ShortcutItem[] {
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

export function readShortcutItems(): ShortcutItem[] {
  return parseShortcutItems(Storage.getItemSync(KEY_SHORTCUT_ITEMS));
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
