import Storage from 'expo-sqlite/kv-store';

import { Settings, Workspace } from './types';

const KEY_WORKSPACES = 'mw.workspaces.v1';
const KEY_ACTIVE_WORKSPACE = 'mw.activeWorkspaceId.v1';
const KEY_SETTINGS = 'mw.settings.v1';
const KEY_ONBOARDED = 'mw.onboarded.v1';
const KEY_SETTINGS_VERSION = 'mw.settingsVersion.v1';

// v2 made greyscale the default. v3 hides icons by default — the workspace is a list of names,
// and icons only load when the user asks for them. Builds before each change persisted the old
// default for every install, so the stored value alone cannot distinguish "user chose this" from
// "never asked".
const SETTINGS_VERSION = 3;

const DEFAULT_SETTINGS: Settings = {
  showIcons: false,
  greyscaleIcons: true,
};

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createWorkspace(name: string): Workspace {
  return {
    id: createId(),
    name: name.trim(),
    appPackages: [],
    createdAt: Date.now(),
  };
}

export function readWorkspaces(): Workspace[] {
  const raw = Storage.getItemSync(KEY_WORKSPACES);
  if (!raw) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isWorkspace);
  } catch {
    return [];
  }
}

export function writeWorkspaces(workspaces: Workspace[]): void {
  Storage.setItemSync(KEY_WORKSPACES, JSON.stringify(workspaces));
}

export function readActiveWorkspaceId(): string | null {
  return Storage.getItemSync(KEY_ACTIVE_WORKSPACE);
}

export function writeActiveWorkspaceId(id: string | null): void {
  if (id === null) {
    Storage.removeItemSync(KEY_ACTIVE_WORKSPACE);
    return;
  }
  Storage.setItemSync(KEY_ACTIVE_WORKSPACE, id);
}

export function readSettings(): Settings {
  const versionRaw = Storage.getItemSync(KEY_SETTINGS_VERSION);
  const version = versionRaw ? Number.parseInt(versionRaw, 10) : 1;

  if (!Number.isFinite(version) || version < SETTINGS_VERSION) {
    // One-time migration: adopt the new default and record the version so a later explicit
    // choice to use colour is respected.
    writeSettings(DEFAULT_SETTINGS);
    Storage.setItemSync(KEY_SETTINGS_VERSION, String(SETTINGS_VERSION));
    return DEFAULT_SETTINGS;
  }

  const raw = Storage.getItemSync(KEY_SETTINGS);
  if (!raw) {
    return DEFAULT_SETTINGS;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return DEFAULT_SETTINGS;
    }
    const candidate = parsed as Partial<Settings>;
    return {
      showIcons:
        typeof candidate.showIcons === 'boolean'
          ? candidate.showIcons
          : DEFAULT_SETTINGS.showIcons,
      greyscaleIcons:
        typeof candidate.greyscaleIcons === 'boolean'
          ? candidate.greyscaleIcons
          : DEFAULT_SETTINGS.greyscaleIcons,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function writeSettings(settings: Settings): void {
  Storage.setItemSync(KEY_SETTINGS, JSON.stringify(settings));
  Storage.setItemSync(KEY_SETTINGS_VERSION, String(SETTINGS_VERSION));
}

export function readOnboarded(): boolean {
  return Storage.getItemSync(KEY_ONBOARDED) === 'true';
}

export function writeOnboarded(value: boolean): void {
  Storage.setItemSync(KEY_ONBOARDED, String(value));
}

function isWorkspace(value: unknown): value is Workspace {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const candidate = value as Partial<Workspace>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.createdAt === 'number' &&
    Array.isArray(candidate.appPackages) &&
    candidate.appPackages.every((item) => typeof item === 'string')
  );
}
