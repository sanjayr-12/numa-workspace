import Storage from 'expo-sqlite/kv-store';

import {
  readCachedInstalledApps,
  readDemoInitialized,
  readDemoLayout,
  readInitialWorkspacesAndHomeApps,
  readSetupComplete,
  writeDemoInitialized,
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

jest.mock('@/features/demo/demo', () => ({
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
  isDemoMode: true,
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
  it('seeds the default demo layout once before the initialization marker exists', () => {
    mockStorage({});

    expect(readInitialWorkspacesAndHomeApps()).toEqual({
      homeApps: ['com.numaspace.demo.gmail'],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [DEMO_WORKSPACE],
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

  it('treats setup as complete in demo mode and persists its marker', () => {
    mockStorage({});
    expect(readSetupComplete()).toBe(true);
    expect(readDemoInitialized()).toBe(false);

    writeDemoInitialized();
    expect(storage.setItemSync).toHaveBeenCalledWith('mw.demoInitialized.v1', 'true');

    mockStorage({ 'mw.demoInitialized.v1': 'true' });
    expect(readDemoInitialized()).toBe(true);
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
