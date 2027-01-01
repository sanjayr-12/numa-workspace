import type { InstalledApp } from '@modules/numa-space/src/WorkspaceLauncher.types';

import { DEFAULT_SORT_ORDER } from '@/constants/sort';
import type { WorkspaceIconId } from '@/constants/workspace-icons';

import type { LayoutSnapshot } from './repository';
import type { Workspace } from './types';

type StarterGroup = {
  id: string;
  name: string;
  icon: WorkspaceIconId;
  categories: readonly InstalledApp['applicationCategory'][];
};

const MAX_APPS_PER_WORKSPACE = 5;

const STARTER_GROUPS: readonly StarterGroup[] = [
  {
    id: 'starter-social',
    name: 'Social',
    icon: 'message',
    categories: ['social'],
  },
  {
    id: 'starter-work',
    name: 'Work',
    icon: 'briefcase',
    categories: ['productivity'],
  },
  {
    id: 'starter-entertainment',
    name: 'Entertainment',
    icon: 'music',
    categories: ['audio', 'video', 'game', 'news'],
  },
];

export function hasStarterMatches(apps: readonly InstalledApp[]): boolean {
  return apps.some((app) =>
    STARTER_GROUPS.some((group) => group.categories.includes(app.applicationCategory))
  );
}

export function buildStarterSetup(
  apps: readonly InstalledApp[],
  createdAt: number = Date.now()
): LayoutSnapshot {
  const workspaces: Workspace[] = [];

  for (const group of STARTER_GROUPS) {
    const appPackages = apps
      .filter((app) => group.categories.includes(app.applicationCategory))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
      .slice(0, MAX_APPS_PER_WORKSPACE)
      .map((app) => app.packageName);

    if (appPackages.length === 0) {
      continue;
    }

    workspaces.push({
      id: group.id,
      name: group.name,
      icon: group.icon,
      sortOrder: DEFAULT_SORT_ORDER,
      appPackages,
      createdAt,
    });
  }

  return { homeApps: [], workspaces };
}
