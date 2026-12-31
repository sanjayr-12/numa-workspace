import { DEFAULT_SORT_ORDER, isSortOrder } from '@/constants/sort';
import {
  DEFAULT_WORKSPACE_ICON,
  isWorkspaceIconId,
  type WorkspaceIconId,
} from '@/constants/workspace-icons';

import type { LayoutSnapshot } from './repository';
import type { Workspace } from './types';
import { createWorkspaceId } from './workspace-id';

export function isValidSetupLayout(layout: LayoutSnapshot): boolean {
  if (
    !layout.homeApps.every((key) => typeof key === 'string' && key.length > 0) ||
    new Set(layout.homeApps).size !== layout.homeApps.length
  ) {
    return false;
  }
  const ids = new Set<string>();
  for (const workspace of layout.workspaces) {
    if (
      typeof workspace.id !== 'string' ||
      workspace.id.length === 0 ||
      ids.has(workspace.id) ||
      typeof workspace.name !== 'string' ||
      workspace.name.length === 0 ||
      workspace.name.trim() !== workspace.name ||
      workspace.name.length > 40 ||
      !isWorkspaceIconId(workspace.icon) ||
      !isSortOrder(workspace.sortOrder) ||
      !Number.isFinite(workspace.createdAt) ||
      !Array.isArray(workspace.appPackages) ||
      workspace.appPackages.some((key) => typeof key !== 'string' || key.length === 0) ||
      new Set(workspace.appPackages).size !== workspace.appPackages.length
    ) {
      return false;
    }
    ids.add(workspace.id);
  }
  return true;
}

export function createDraftWorkspace(
  name: string,
  icon: WorkspaceIconId = DEFAULT_WORKSPACE_ICON,
  appPackages: readonly string[] = []
): Workspace {
  return {
    id: createWorkspaceId(),
    name: name.trim(),
    icon,
    sortOrder: DEFAULT_SORT_ORDER,
    appPackages: [...new Set(appPackages)],
    createdAt: Date.now(),
  };
}

export function setDraftHomeApps(
  draft: LayoutSnapshot,
  homeApps: readonly string[]
): LayoutSnapshot {
  const next = [...new Set(homeApps.filter((key) => key.length > 0))];
  if (
    next.length === draft.homeApps.length &&
    next.every((key, index) => key === draft.homeApps[index])
  ) {
    return draft;
  }
  return { ...draft, homeApps: next };
}

export function saveDraftWorkspace(draft: LayoutSnapshot, workspace: Workspace): LayoutSnapshot {
  const name = workspace.name.trim();
  if (!name || name.length > 40 || !isWorkspaceIconId(workspace.icon)) {
    return draft;
  }
  const appPackages = [...new Set(workspace.appPackages.filter((key) => key.length > 0))];
  const normalized = { ...workspace, name, appPackages };
  const existingIndex = draft.workspaces.findIndex((item) => item.id === workspace.id);
  if (existingIndex === -1) {
    return { ...draft, workspaces: [...draft.workspaces, normalized] };
  }
  return {
    ...draft,
    workspaces: draft.workspaces.map((item, index) =>
      index === existingIndex ? normalized : item
    ),
  };
}

export function removeDraftWorkspace(draft: LayoutSnapshot, id: string): LayoutSnapshot {
  if (!draft.workspaces.some((workspace) => workspace.id === id)) {
    return draft;
  }
  return {
    ...draft,
    workspaces: draft.workspaces.filter((workspace) => workspace.id !== id),
  };
}

export function hasSetupContent(draft: LayoutSnapshot): boolean {
  return draft.homeApps.length > 0 || draft.workspaces.length > 0;
}

export { DEFAULT_WORKSPACE_ICON };
