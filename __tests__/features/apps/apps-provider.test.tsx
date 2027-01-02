import { act, renderHook } from '@testing-library/react-native';
import { PropsWithChildren } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { AppsProvider, useApps } from '@/features/apps/apps-provider';
import { clearNativeIconCache, loadInstalledApps } from '@/features/apps/launcher';
import {
  readCachedInstalledApps,
  writeCachedInstalledApps,
} from '@/features/workspaces/repository';
import { clearIconCache, invalidateIconsForPackages } from '@/hooks/icon-store';

import type { InstalledApp } from '@modules/numa-space/src/WorkspaceLauncher.types';

let mockAppsChangedListener: ((params?: { packages: string[] }) => void) | null = null;

jest.mock('@/features/workspaces/repository', () => ({
  readCachedInstalledApps: jest.fn(),
  writeCachedInstalledApps: jest.fn(),
}));

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceSettings: () => ({
    showIcons: false,
    greyscaleIcons: true,
    iconStyle: 'monochrome',
    disableFriction: true,
  }),
}));

jest.mock('@/features/apps/launcher', () => ({
  addListener: jest.fn((eventName: string, listener: (params?: { packages: string[] }) => void) => {
    if (eventName === 'onAppsChanged') {
      mockAppsChangedListener = listener;
    }
    return { remove: jest.fn() };
  }),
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
const clearNativeIcons = jest.mocked(clearNativeIconCache);
const clearIcons = jest.mocked(clearIconCache);
const invalidateIcons = jest.mocked(invalidateIconsForPackages);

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

const staleApp: InstalledApp = {
  packageName: 'com.example.stale',
  activityName: 'com.example.stale.Main',
  label: 'Stale',
  isSystem: false,
};

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

let mockAppStateListener: ((state: AppStateStatus) => void) | null = null;

function setAppStateValue(state: AppStateStatus) {
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: state });
}

async function changeAppState(state: AppStateStatus) {
  setAppStateValue(state);
  await act(async () => {
    mockAppStateListener?.(state);
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('AppsProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    readCached.mockReturnValue([]);
    writeCached.mockImplementation(() => {});
    mockAppsChangedListener = null;
    mockAppStateListener = null;
    setAppStateValue('active');
    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
      if (type === 'change') {
        mockAppStateListener = handler as (state: AppStateStatus) => void;
      }
      return { remove: jest.fn() } as ReturnType<typeof AppState.addEventListener>;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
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

  it('updates a cached app when the refreshed scan adds only category metadata', async () => {
    const categorizedApp: InstalledApp = { ...cachedApp, applicationCategory: 'social' };
    readCached.mockReturnValue([cachedApp]);
    loadApps.mockResolvedValue([categorizedApp]);

    const { result } = await renderHook(() => useApps(), { wrapper });

    expect(result.current.apps).toEqual([categorizedApp]);
    expect(writeCached).toHaveBeenCalledWith([categorizedApp]);
  });

  it('treats a missing cached category and a null native category as unchanged', async () => {
    const nullCategoryApp = {
      ...cachedApp,
      applicationCategory: null,
    } as unknown as InstalledApp;
    readCached.mockReturnValue([cachedApp]);
    loadApps.mockResolvedValue([nullCategoryApp]);

    const { result } = await renderHook(() => useApps(), { wrapper });

    expect(result.current.apps).toEqual([cachedApp]);
    expect(writeCached).not.toHaveBeenCalled();
  });

  it('ignores an older reload that resolves after a newer scan', async () => {
    readCached.mockReturnValue([cachedApp]);
    const startup = deferred<InstalledApp[]>();
    const older = deferred<InstalledApp[]>();
    const newer = deferred<InstalledApp[]>();
    loadApps
      .mockImplementationOnce(() => startup.promise)
      .mockImplementationOnce(() => older.promise)
      .mockImplementationOnce(() => newer.promise);

    const { result, unmount } = await renderHook(() => useApps(), { wrapper });
    await act(async () => {
      startup.resolve([cachedApp]);
      await Promise.resolve();
    });

    await act(() => {
      mockAppsChangedListener?.({ packages: ['com.example.old'] });
      mockAppsChangedListener?.({ packages: ['com.example.new'] });
    });
    expect(loadApps).toHaveBeenCalledTimes(3);

    await act(async () => {
      newer.resolve([freshApp]);
      await Promise.resolve();
    });
    expect(result.current.apps).toEqual([freshApp]);

    await act(async () => {
      older.resolve([staleApp]);
      await Promise.resolve();
    });
    expect(result.current.apps).toEqual([freshApp]);
    expect(writeCached).toHaveBeenCalledTimes(1);
    expect(writeCached).toHaveBeenCalledWith([freshApp]);
    await unmount();
  });

  it('ignores a startup scan that resolves after a newer reload', async () => {
    readCached.mockReturnValue([cachedApp]);
    const startup = deferred<InstalledApp[]>();
    const reload = deferred<InstalledApp[]>();
    loadApps
      .mockImplementationOnce(() => startup.promise)
      .mockImplementationOnce(() => reload.promise);

    const { result, unmount } = await renderHook(() => useApps(), { wrapper });

    await act(() => {
      mockAppsChangedListener?.({ packages: ['com.example.fresh'] });
    });
    await act(async () => {
      reload.resolve([freshApp]);
      await Promise.resolve();
    });
    expect(result.current.apps).toEqual([freshApp]);

    await act(async () => {
      startup.resolve([staleApp]);
      await Promise.resolve();
    });
    expect(result.current.apps).toEqual([freshApp]);
    expect(writeCached).toHaveBeenCalledTimes(1);
    expect(writeCached).toHaveBeenCalledWith([freshApp]);
    await unmount();
  });

  it('keeps a backgrounded full refresh pending even when package events follow', async () => {
    setAppStateValue('background');
    readCached.mockReturnValue([cachedApp]);
    loadApps.mockResolvedValue([cachedApp]);

    const { unmount } = await renderHook(() => useApps(), { wrapper });
    loadApps.mockClear();
    clearNativeIcons.mockClear();
    clearIcons.mockClear();
    invalidateIcons.mockClear();

    await act(() => {
      mockAppsChangedListener?.({ packages: [] });
      mockAppsChangedListener?.({ packages: ['com.example.fresh'] });
    });
    expect(loadApps).not.toHaveBeenCalled();
    expect(clearNativeIcons).not.toHaveBeenCalled();
    expect(invalidateIcons).not.toHaveBeenCalled();

    await changeAppState('active');

    expect(clearNativeIcons).toHaveBeenCalledTimes(1);
    expect(clearIcons).toHaveBeenCalledTimes(1);
    expect(invalidateIcons).not.toHaveBeenCalled();
    expect(loadApps).toHaveBeenCalledTimes(1);
    await unmount();
  });
});
