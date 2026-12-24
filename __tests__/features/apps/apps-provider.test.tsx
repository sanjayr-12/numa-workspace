import { act, renderHook } from '@testing-library/react-native';
import { PropsWithChildren } from 'react';

import { AppsProvider, useApps } from '@/features/apps/apps-provider';
import { loadInstalledApps } from '@/features/apps/launcher';
import {
  readCachedInstalledApps,
  writeCachedInstalledApps,
} from '@/features/workspaces/repository';

import type { InstalledApp } from '@modules/numa-space/src/WorkspaceLauncher.types';

jest.mock('@/features/workspaces/repository', () => ({
  readCachedInstalledApps: jest.fn(),
  writeCachedInstalledApps: jest.fn(),
}));

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceSettings: () => ({
    showIcons: false,
    greyscaleIcons: true,
    disableFriction: true,
  }),
}));

jest.mock('@/features/apps/launcher', () => ({
  addListener: jest.fn(() => ({ remove: jest.fn() })),
  clearNativeIconCache: jest.fn(async () => {}),
  getIcons: jest.fn(async () => ({})),
  invalidateInstalledApps: jest.fn(),
  isNativeAvailable: true,
  loadInstalledApps: jest.fn(),
}));

jest.mock('@/hooks/icon-store', () => ({
  clearIconCache: jest.fn(),
  configureIconStore: jest.fn(),
  invalidateIconsForPackages: jest.fn(),
  setIconLoadingActive: jest.fn(),
  setIconVariant: jest.fn(),
}));

const readCached = jest.mocked(readCachedInstalledApps);
const writeCached = jest.mocked(writeCachedInstalledApps);
const loadApps = jest.mocked(loadInstalledApps);

function wrapper({ children }: PropsWithChildren) {
  return <AppsProvider>{children}</AppsProvider>;
}

const cachedApp: InstalledApp = {
  packageName: 'com.example.cached',
  activityName: 'com.example.cached.Main',
  label: 'Cached',
  isSystem: false,
};

const freshApp: InstalledApp = {
  packageName: 'com.example.fresh',
  activityName: 'com.example.fresh.Main',
  label: 'Fresh',
  isSystem: true,
};

describe('AppsProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    readCached.mockReturnValue([]);
    writeCached.mockImplementation(() => {});
  });

  it('hydrates immediately from the cached snapshot and ignores an empty scan', async () => {
    readCached.mockReturnValue([cachedApp]);
    let resolveScan: (apps: InstalledApp[]) => void = () => {};
    loadApps.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveScan = resolve;
        })
    );

    const { result, unmount } = await renderHook(() => useApps(), { wrapper });

    expect(result.current.ready).toBe(true);
    expect(result.current.apps).toEqual([cachedApp]);
    expect(result.current.appsByPackage.get(cachedApp.packageName)).toEqual(cachedApp);

    await act(async () => {
      resolveScan([]);
      await Promise.resolve();
    });

    expect(result.current.ready).toBe(true);
    expect(result.current.apps).toEqual([cachedApp]);
    expect(writeCached).not.toHaveBeenCalled();
    await unmount();
  });

  it('marks ready and persists the first non-empty scan when there is no cache', async () => {
    loadApps.mockResolvedValue([freshApp]);

    const { result } = await renderHook(() => useApps(), { wrapper });

    expect(result.current.ready).toBe(true);
    expect(result.current.apps).toEqual([freshApp]);
    expect(writeCached).toHaveBeenCalledWith([freshApp]);
  });

  it('replaces and persists a cached snapshot when the fresh scan differs', async () => {
    readCached.mockReturnValue([cachedApp]);
    loadApps.mockResolvedValue([freshApp]);

    const { result } = await renderHook(() => useApps(), { wrapper });

    expect(result.current.apps).toEqual([freshApp]);
    expect(result.current.ready).toBe(true);
    expect(writeCached).toHaveBeenCalledWith([freshApp]);
  });
});
