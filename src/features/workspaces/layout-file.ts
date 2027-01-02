import {
  parseShortcutItemKey,
  shortcutItemKey,
  type ShortcutItem,
} from '@/constants/launcher-items';
import { isSortOrder, type SortOrder } from '@/constants/sort';
import {
  DEFAULT_WORKSPACE_ICON,
  isWorkspaceIconId,
  type WorkspaceIconId,
} from '@/constants/workspace-icons';

import type { Workspace } from './types';

export const LAYOUT_FILE_FORMAT = 'numa-space-layout';
export const LAYOUT_FILE_VERSION = 1;
export const LAYOUT_FILE_NAME = 'numa-space-layout.json';
export const MAX_LAYOUT_FILE_BYTES = 128 * 1024;

const MAX_WORKSPACES = 100;
const MAX_ITEMS = 1000;
const MAX_METADATA = 1000;
const MAX_WORKSPACE_NAME = 40;
const MAX_KEY_LENGTH = 255;
const MAX_LABEL_LENGTH = 120;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

export type LayoutFileApp = {
  packageName: string;
  label: string;
};

export type LayoutFileShortcut = {
  packageName: string;
  shortcutId: string;
  label: string;
};

export type LayoutFileWorkspace = {
  name: string;
  icon: WorkspaceIconId;
  sortOrder: SortOrder;
  createdAt?: number;
  apps: string[];
};

export type LayoutFileData = {
  format: typeof LAYOUT_FILE_FORMAT;
  version: typeof LAYOUT_FILE_VERSION;
  exportedAt?: string;
  appVersion?: string;
  layout: {
    homeApps: string[];
    homeSortOrder: SortOrder;
    homeWorkspaceSortOrder: SortOrder;
    workspaces: LayoutFileWorkspace[];
    shortcuts: LayoutFileShortcut[];
    apps: LayoutFileApp[];
  };
};

export type LayoutFileWarning =
  | 'duplicate-entry'
  | 'invalid-entry'
  | 'workspace-skipped'
  | 'defaulted-value'
  | 'missing-shortcut-metadata';

export type LayoutParseErrorReason =
  'empty' | 'not-json' | 'not-layout' | 'unsupported-version' | 'too-large' | 'invalid';

export type LayoutFileParseResult =
  | { ok: true; file: LayoutFileData; warnings: LayoutFileWarning[] }
  | { ok: false; reason: LayoutParseErrorReason };

type Normalized<T> = { ok: true; value: T } | { ok: false; reason: LayoutParseErrorReason };

type LayoutExportInput = {
  homeApps: readonly string[];
  homeSortOrder: SortOrder;
  homeWorkspaceSortOrder: SortOrder;
  workspaces: readonly Workspace[];
  shortcutItems: readonly ShortcutItem[];
  appLabels?: ReadonlyMap<string, string>;
  appVersion?: string | null;
  exportedAt?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCleanText(value: unknown, maxLength: number): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= maxLength &&
    !CONTROL_CHARS.test(value)
  );
}

export function isValidWorkspaceName(value: unknown): value is string {
  return isCleanText(value, MAX_WORKSPACE_NAME) && value.trim() === value;
}

function isPackageName(value: unknown): value is string {
  return isCleanText(value, MAX_KEY_LENGTH) && !value.includes(':') && !/\s/.test(value);
}

export function isValidLayoutItemKey(value: unknown): value is string {
  if (!isCleanText(value, MAX_KEY_LENGTH)) {
    return false;
  }
  if (!value.startsWith('shortcut:')) {
    return isPackageName(value);
  }
  const parsed = parseShortcutItemKey(value);
  return (
    parsed !== null &&
    isPackageName(parsed.packageName) &&
    isCleanText(parsed.shortcutId, MAX_KEY_LENGTH)
  );
}

function normalizeLabel(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return isCleanText(trimmed, MAX_LABEL_LENGTH) ? trimmed : null;
}

function addWarning(warnings: Set<LayoutFileWarning>, warning: LayoutFileWarning): void {
  warnings.add(warning);
}

function normalizeKeys(raw: unknown, warnings: Set<LayoutFileWarning>): Normalized<string[]> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, reason: 'invalid' };
  }
  if (raw.length > MAX_ITEMS) {
    return { ok: false, reason: 'too-large' };
  }
  const seen = new Set<string>();
  const keys: string[] = [];
  for (const entry of raw) {
    if (!isValidLayoutItemKey(entry)) {
      addWarning(warnings, 'invalid-entry');
      continue;
    }
    if (seen.has(entry)) {
      addWarning(warnings, 'duplicate-entry');
      continue;
    }
    seen.add(entry);
    keys.push(entry);
  }
  return { ok: true, value: keys };
}

function normalizeSortOrder(raw: unknown, warnings: Set<LayoutFileWarning>): SortOrder {
  if (isSortOrder(raw)) {
    return raw;
  }
  if (raw !== undefined) {
    addWarning(warnings, 'defaulted-value');
  }
  return 'custom';
}

function normalizeWorkspaces(
  raw: unknown,
  warnings: Set<LayoutFileWarning>
): Normalized<LayoutFileWorkspace[]> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, reason: 'invalid' };
  }
  if (raw.length > MAX_WORKSPACES) {
    return { ok: false, reason: 'too-large' };
  }

  const workspaces: LayoutFileWorkspace[] = [];
  for (const value of raw) {
    if (!isRecord(value)) {
      addWarning(warnings, 'workspace-skipped');
      continue;
    }
    if (typeof value.name !== 'string' || CONTROL_CHARS.test(value.name)) {
      addWarning(warnings, 'workspace-skipped');
      continue;
    }
    const name = value.name.trim();
    if (!isValidWorkspaceName(name)) {
      addWarning(warnings, 'workspace-skipped');
      continue;
    }
    if (!Array.isArray(value.apps)) {
      addWarning(warnings, 'workspace-skipped');
      continue;
    }
    if (value.apps.length > MAX_ITEMS) {
      return { ok: false, reason: 'too-large' };
    }
    const appsRes = normalizeKeys(value.apps, warnings);
    if (!appsRes.ok) {
      return appsRes;
    }

    let icon: WorkspaceIconId = DEFAULT_WORKSPACE_ICON;
    if (value.icon !== undefined) {
      if (isWorkspaceIconId(value.icon)) {
        icon = value.icon;
      } else {
        addWarning(warnings, 'defaulted-value');
      }
    }

    const sortOrder = normalizeSortOrder(value.sortOrder, warnings);
    let createdAt: number | undefined;
    if (value.createdAt !== undefined) {
      if (
        typeof value.createdAt === 'number' &&
        Number.isFinite(value.createdAt) &&
        value.createdAt >= 0
      ) {
        createdAt = value.createdAt;
      } else {
        addWarning(warnings, 'defaulted-value');
      }
    }

    workspaces.push({
      name,
      icon,
      sortOrder,
      ...(createdAt !== undefined ? { createdAt } : {}),
      apps: appsRes.value,
    });
  }

  return { ok: true, value: workspaces };
}

function normalizeShortcuts(
  raw: unknown,
  warnings: Set<LayoutFileWarning>
): Normalized<LayoutFileShortcut[]> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, reason: 'invalid' };
  }
  if (raw.length > MAX_METADATA) {
    return { ok: false, reason: 'too-large' };
  }

  const seen = new Set<string>();
  const shortcuts: LayoutFileShortcut[] = [];
  for (const value of raw) {
    if (!isRecord(value)) {
      addWarning(warnings, 'invalid-entry');
      continue;
    }
    const { packageName, shortcutId } = value;
    const label = normalizeLabel(value.label);
    if (!isPackageName(packageName) || !isCleanText(shortcutId, MAX_KEY_LENGTH) || label === null) {
      addWarning(warnings, 'invalid-entry');
      continue;
    }
    const key = shortcutItemKey(packageName, shortcutId);
    if (seen.has(key)) {
      addWarning(warnings, 'duplicate-entry');
      continue;
    }
    seen.add(key);
    shortcuts.push({ packageName, shortcutId, label });
  }
  return { ok: true, value: shortcuts };
}

function normalizeApps(
  raw: unknown,
  warnings: Set<LayoutFileWarning>
): Normalized<LayoutFileApp[]> {
  if (raw === undefined || raw === null) {
    return { ok: true, value: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, reason: 'invalid' };
  }
  if (raw.length > MAX_METADATA) {
    return { ok: false, reason: 'too-large' };
  }

  const seen = new Set<string>();
  const apps: LayoutFileApp[] = [];
  for (const value of raw) {
    if (!isRecord(value)) {
      addWarning(warnings, 'invalid-entry');
      continue;
    }
    const { packageName } = value;
    const label = normalizeLabel(value.label);
    if (!isPackageName(packageName) || label === null) {
      addWarning(warnings, 'invalid-entry');
      continue;
    }
    if (seen.has(packageName)) {
      addWarning(warnings, 'duplicate-entry');
      continue;
    }
    seen.add(packageName);
    apps.push({ packageName, label });
  }
  return { ok: true, value: apps };
}

function normalizeOptionalText(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return isCleanText(trimmed, 64) ? trimmed : undefined;
}

export function parseLayoutFile(text: string): LayoutFileParseResult {
  if (typeof text !== 'string') {
    return { ok: false, reason: 'invalid' };
  }
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { ok: false, reason: 'invalid' };
  }
  if (cleaned.length > MAX_LAYOUT_FILE_BYTES) {
    return { ok: false, reason: 'too-large' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  if (!isRecord(parsed)) {
    return { ok: false, reason: 'not-layout' };
  }
  if (parsed.format !== LAYOUT_FILE_FORMAT) {
    return { ok: false, reason: 'not-layout' };
  }
  if (
    typeof parsed.version !== 'number' ||
    !Number.isInteger(parsed.version) ||
    parsed.version < 1
  ) {
    return { ok: false, reason: 'invalid' };
  }
  if (parsed.version > LAYOUT_FILE_VERSION) {
    return { ok: false, reason: 'unsupported-version' };
  }
  if (!isRecord(parsed.layout)) {
    return { ok: false, reason: 'invalid' };
  }

  const layout = parsed.layout;
  const warnings = new Set<LayoutFileWarning>();

  const homeAppsRes = normalizeKeys(layout.homeApps, warnings);
  if (!homeAppsRes.ok) {
    return homeAppsRes;
  }
  const workspacesRes = normalizeWorkspaces(layout.workspaces, warnings);
  if (!workspacesRes.ok) {
    return workspacesRes;
  }
  const shortcutsRes = normalizeShortcuts(layout.shortcuts, warnings);
  if (!shortcutsRes.ok) {
    return shortcutsRes;
  }
  const appsRes = normalizeApps(layout.apps, warnings);
  if (!appsRes.ok) {
    return appsRes;
  }

  const shortcutsByKey = new Map(
    shortcutsRes.value.map((shortcut) => [
      shortcutItemKey(shortcut.packageName, shortcut.shortcutId),
      shortcut,
    ])
  );
  const referencedShortcuts = new Set<string>();
  const filterKeys = (keys: readonly string[]): string[] => {
    const result: string[] = [];
    for (const key of keys) {
      if (parseShortcutItemKey(key)) {
        if (!shortcutsByKey.has(key)) {
          addWarning(warnings, 'missing-shortcut-metadata');
          continue;
        }
        referencedShortcuts.add(key);
      }
      result.push(key);
    }
    return result;
  };

  const homeApps = filterKeys(homeAppsRes.value);
  const workspaces = workspacesRes.value.map((workspace) => ({
    ...workspace,
    apps: filterKeys(workspace.apps),
  }));
  const homeSortOrder = normalizeSortOrder(layout.homeSortOrder, warnings);
  const homeWorkspaceSortOrder = normalizeSortOrder(layout.homeWorkspaceSortOrder, warnings);

  if (homeApps.length === 0 && workspaces.length === 0) {
    return { ok: false, reason: 'empty' };
  }

  const referencedPackages = new Set<string>();
  const addReferencedPackage = (key: string) => {
    const parsedShortcut = parseShortcutItemKey(key);
    referencedPackages.add(parsedShortcut ? parsedShortcut.packageName : key);
  };
  homeApps.forEach(addReferencedPackage);
  for (const workspace of workspaces) {
    workspace.apps.forEach(addReferencedPackage);
  }

  const shortcuts = shortcutsRes.value
    .filter((shortcut) =>
      referencedShortcuts.has(shortcutItemKey(shortcut.packageName, shortcut.shortcutId))
    )
    .map((shortcut) => ({ ...shortcut }));
  const apps = appsRes.value
    .filter((app) => referencedPackages.has(app.packageName))
    .map((app) => ({ ...app }));

  const exportedAt = normalizeOptionalText(parsed.exportedAt);
  const appVersion = normalizeOptionalText(parsed.appVersion);

  return {
    ok: true,
    warnings: [...warnings],
    file: {
      format: LAYOUT_FILE_FORMAT,
      version: LAYOUT_FILE_VERSION,
      ...(exportedAt !== undefined ? { exportedAt } : {}),
      ...(appVersion !== undefined ? { appVersion } : {}),
      layout: {
        homeApps,
        homeSortOrder,
        homeWorkspaceSortOrder,
        workspaces,
        shortcuts,
        apps,
      },
    },
  };
}

export function buildLayoutFile(input: LayoutExportInput): LayoutFileData {
  const homeApps = [...input.homeApps];
  const workspaces = input.workspaces.map((workspace) => ({
    name: workspace.name,
    icon: workspace.icon,
    sortOrder: workspace.sortOrder,
    createdAt: workspace.createdAt,
    apps: [...workspace.appPackages],
  }));

  const referencedPackages = new Set<string>();
  const referencedShortcuts = new Set<string>();
  const addKey = (key: string) => {
    const parsed = parseShortcutItemKey(key);
    if (parsed) {
      referencedShortcuts.add(key);
      referencedPackages.add(parsed.packageName);
      return;
    }
    referencedPackages.add(key);
  };
  homeApps.forEach(addKey);
  for (const workspace of workspaces) {
    workspace.apps.forEach(addKey);
  }

  const shortcuts = input.shortcutItems
    .filter((item) => referencedShortcuts.has(shortcutItemKey(item.packageName, item.shortcutId)))
    .map((item) => ({
      packageName: item.packageName,
      shortcutId: item.shortcutId,
      label: item.label,
    }));
  const apps = [...referencedPackages].flatMap((packageName) => {
    const label = input.appLabels?.get(packageName);
    return label ? [{ packageName, label }] : [];
  });

  const exportedAt = input.exportedAt ?? new Date().toISOString();
  const appVersion = input.appVersion?.trim();
  return {
    format: LAYOUT_FILE_FORMAT,
    version: LAYOUT_FILE_VERSION,
    exportedAt,
    ...(appVersion ? { appVersion } : {}),
    layout: {
      homeApps,
      homeSortOrder: input.homeSortOrder,
      homeWorkspaceSortOrder: input.homeWorkspaceSortOrder,
      workspaces,
      shortcuts,
      apps,
    },
  };
}

export function serializeLayoutFile(file: LayoutFileData): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}
