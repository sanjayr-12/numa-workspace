import { invalidateInstalledApps, loadInstalledApps } from '@/features/apps/launcher';

import type { InstalledApp } from '@modules/numa-space/src/WorkspaceLauncher.types';

const mockGetInstalledApps = jest.fn<Promise<InstalledApp[]>, []>();

jest.mock('@/features/preview/environment', () => ({
  isDemoMode: false,
}));

jest.mock('@modules/numa-space/src/WorkspaceLauncherModule', () => ({
  __esModule: true,
  default: {
    getInstalledApps: () => mockGetInstalledApps(),
  },
}));

jest.mock('@modules/numa-space/src/WorkspaceClockView', () => ({
  __esModule: true,
  default: () => null,
}));

const olderApp: InstalledApp = {
  packageName: 'com.example.older',
  activityName: 'com.example.older.Main',
  label: 'Older',
  isSystem: false,
};

const newerApp: InstalledApp = {
  packageName: 'com.example.newer',
  activityName: 'com.example.newer.Main',
  label: 'Newer',
  isSystem: false,
};

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('installed-app module cache', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    invalidateInstalledApps();
  });

  it('does not let an older scan overwrite a newer cached scan', async () => {
    const older = deferred<InstalledApp[]>();
    const newer = deferred<InstalledApp[]>();
    mockGetInstalledApps
      .mockImplementationOnce(() => older.promise)
      .mockImplementationOnce(() => newer.promise);

    const olderScan = loadInstalledApps();
    invalidateInstalledApps();
    const newerScan = loadInstalledApps();

    newer.resolve([newerApp]);
    await expect(newerScan).resolves.toEqual([newerApp]);

    older.resolve([olderApp]);
    await expect(olderScan).resolves.toEqual([olderApp]);

    mockGetInstalledApps.mockClear();
    await expect(loadInstalledApps()).resolves.toEqual([newerApp]);
    expect(mockGetInstalledApps).not.toHaveBeenCalled();
  });

  it('does not cache an in-flight scan after invalidation', async () => {
    const scan = deferred<InstalledApp[]>();
    mockGetInstalledApps
      .mockImplementationOnce(() => scan.promise)
      .mockResolvedValueOnce([newerApp]);

    const pendingScan = loadInstalledApps();
    invalidateInstalledApps();
    scan.resolve([olderApp]);
    await expect(pendingScan).resolves.toEqual([olderApp]);

    await expect(loadInstalledApps()).resolves.toEqual([newerApp]);
    expect(mockGetInstalledApps).toHaveBeenCalledTimes(2);
  });
});
