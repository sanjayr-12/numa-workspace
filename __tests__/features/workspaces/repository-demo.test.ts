import Storage from 'expo-sqlite/kv-store';

import {
  readCachedInstalledApps,
  readDemoLayout,
  readInitialWorkspacesAndHomeApps,
  readSetupComplete,
  readOnboarded,
} from '@/features/workspaces/repository';

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: jest.fn(),
    setItemSync: jest.fn(),
  },
}));

const DEMO_WORKSPACE = {
  id: 'demo-work',
  name: 'Work',
  icon: 'briefcase' as const,
  sortOrder: 'custom' as const,
  appPackages: ['com.numaspace.demo.slack'],
  createdAt: 1,
};

jest.mock('@/features/preview/environment', () => ({ isDemoMode: true }));
jest.mock('@/features/preview/fixtures', () => ({
  DEMO_HOME_APPS: ['com.numaspace.demo.gmail'],
  DEMO_WORKSPACES: [
    {
      id: 'demo-work',
      name: 'Work',
      icon: 'briefcase',
      sortOrder: 'custom',
      appPackages: ['com.numaspace.demo.slack'],
      createdAt: 1,
    },
  ],
}));

type StorageMock = {
  getItemSync: jest.Mock;
  setItemSync: jest.Mock;
};

const storage = Storage as unknown as StorageMock;

function mockStorage(values: Record<string, string>): void {
  storage.getItemSync.mockImplementation((key: string) => values[key] ?? null);
}

beforeEach(() => {
  jest.clearAllMocks();
  storage.getItemSync.mockImplementation(() => null);
  storage.setItemSync.mockImplementation(() => {});
});

describe('Expo Go demo persistence', () => {
  it('starts a fresh preview with Welcome and no preset layout', () => {
    mockStorage({});
    expect(readOnboarded()).toBe(false);
    expect(readSetupComplete()).toBe(false);

    expect(readInitialWorkspacesAndHomeApps()).toEqual({
      homeApps: [],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [],
    });
  });

  it('keeps an intentionally cleared preview empty after the marker is set', () => {
    mockStorage({
      'mw.demoInitialized.v1': 'true',
      'mw.homeApps.v1': '[]',
      'mw.workspaces.v1': '[]',
    });

    expect(readInitialWorkspacesAndHomeApps()).toEqual({
      homeApps: [],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [],
    });
  });

  it('never replaces saved preview content just because the marker is absent', () => {
    mockStorage({
      'mw.homeApps.v1': JSON.stringify(['saved.app']),
      'mw.workspaces.v1': '[]',
    });

    expect(readInitialWorkspacesAndHomeApps().homeApps).toEqual(['saved.app']);
  });

  it('returns fresh clones for resetting demo data', () => {
    const first = readDemoLayout();
    first.workspaces[0].appPackages.push('changed');

    const second = readDemoLayout();
    expect(second).toEqual({
      homeApps: ['com.numaspace.demo.gmail'],
      workspaces: [DEMO_WORKSPACE],
    });
    expect(DEMO_WORKSPACE.appPackages).toEqual(['com.numaspace.demo.slack']);
  });

  it('keeps previous demo installations on Home', () => {
    mockStorage({ 'mw.demoInitialized.v1': 'true', 'mw.homeApps.v1': '[]' });
    expect(readOnboarded()).toBe(true);
    expect(readSetupComplete()).toBe(true);
  });

  it('reads cached demo app categories without breaking legacy entries', () => {
    mockStorage({
      'mw.installedApps.v1': JSON.stringify([
        {
          packageName: 'demo.chat',
          activityName: 'demo.chat.Main',
          label: 'Chat',
          isSystem: false,
          applicationCategory: 'social',
        },
        {
          packageName: 'demo.legacy',
          activityName: 'demo.legacy.Main',
          label: 'Legacy',
          isSystem: false,
        },
      ]),
    });

    expect(readCachedInstalledApps()).toEqual([
      {
        packageName: 'demo.chat',
        activityName: 'demo.chat.Main',
        label: 'Chat',
        isSystem: false,
        applicationCategory: 'social',
      },
      {
        packageName: 'demo.legacy',
        activityName: 'demo.legacy.Main',
        label: 'Legacy',
        isSystem: false,
      },
    ]);
  });
});
