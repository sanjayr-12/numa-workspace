import Storage from 'expo-sqlite/kv-store';

import { Settings, Workspace } from './types';

const KEY_WORKSPACES = 'mw.workspaces.v1';
const KEY_ACTIVE_WORKSPACE = 'mw.activeWorkspaceId.v1';
const KEY_SETTINGS = 'mw.settings.v1';
const KEY_ONBOARDED = 'mw.onboarded.v1';

const DEFAULT_SETTINGS: Settings = {
  greyscaleIcons: false,
  holdToLaunchPackages: [],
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
      greyscaleIcons:
        typeof candidate.greyscaleIcons === 'boolean'
          ? candidate.greyscaleIcons
          : DEFAULT_SETTINGS.greyscaleIcons,
      holdToLaunchPackages: Array.isArray(candidate.holdToLaunchPackages)
        ? candidate.holdToLaunchPackages.filter(
            (value): value is string => typeof value === 'string'
          )
        : DEFAULT_SETTINGS.holdToLaunchPackages,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function writeSettings(settings: Settings): void {
  Storage.setItemSync(KEY_SETTINGS, JSON.stringify(settings));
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
