import Storage from 'expo-sqlite/kv-store';

import {
  readInitialWorkspacesAndHomeApps,
  readSettings,
  writeHomeWorkspaceSortOrder,
} from '@/features/workspaces/repository';

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: jest.fn(),
    setItemSync: jest.fn(),
  },
}));

jest.mock('@/constants/demo', () => ({
  DEMO_HOME_APPS: [],
  DEMO_WORKSPACES: [],
  isDemoMode: false,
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

describe('readInitialWorkspacesAndHomeApps', () => {
  it('returns empty defaults and custom sort orders when storage is empty', () => {
    expect(readInitialWorkspacesAndHomeApps()).toEqual({
      homeApps: [],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [],
    });
  });

  it('parses valid state and drops invalid workspaces', () => {
    mockStorage({
      'mw.homeApps.v1': JSON.stringify(['demo.a']),
      'mw.homeSort.v1': 'za',
      'mw.homeWorkspaceSort.v1': 'az',
      'mw.workspaces.v1': JSON.stringify([
        {
          id: 'work',
          name: 'Work',
          icon: 'briefcase',
          sortOrder: 'az',
          appPackages: ['a', 'a', 'b'],
          createdAt: 100,
        },
        {
          id: 'broken',
          name: 'Broken',
          icon: 'not-an-icon',
          sortOrder: 'not-a-sort',
          appPackages: ['x'],
          createdAt: 200,
        },
        { id: 'invalid' },
      ]),
    });

    const result = readInitialWorkspacesAndHomeApps();

    expect(result.homeApps).toEqual(['demo.a']);
    expect(result.homeSortOrder).toBe('za');
    expect(result.homeWorkspaceSortOrder).toBe('az');
    expect(result.workspaces).toEqual([
      {
        id: 'work',
        name: 'Work',
        icon: 'briefcase',
        sortOrder: 'az',
        appPackages: ['a', 'b'],
        createdAt: 100,
      },
      {
        id: 'broken',
        name: 'Broken',
        icon: 'folder',
        sortOrder: 'custom',
        appPackages: ['x'],
        createdAt: 200,
      },
    ]);
  });

  it('falls back on corrupt JSON and invalid sort values', () => {
    mockStorage({
      'mw.homeApps.v1': '{',
      'mw.homeSort.v1': 'nope',
      'mw.homeWorkspaceSort.v1': 'nope',
      'mw.workspaces.v1': 'not-json',
    });

    expect(readInitialWorkspacesAndHomeApps()).toEqual({
      homeApps: [],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [],
    });
  });

  it('promotes the pre-1.4.0 Home workspace into homeApps', () => {
    mockStorage({
      'mw.workspaces.v1': JSON.stringify([
        {
          id: 'home',
          name: 'Home',
          icon: 'folder',
          sortOrder: 'custom',
          appPackages: ['a', 'a', 'b'],
          createdAt: 1,
        },
      ]),
    });

    expect(readInitialWorkspacesAndHomeApps()).toEqual({
      homeApps: ['a', 'b'],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [],
    });
  });

  it('keeps a Home-named workspace when it is not the active legacy workspace', () => {
    mockStorage({
      'mw.activeWorkspaceId.v1': 'other',
      'mw.workspaces.v1': JSON.stringify([
        {
          id: 'home',
          name: 'Home',
          icon: 'folder',
          sortOrder: 'custom',
          appPackages: ['a'],
          createdAt: 1,
        },
      ]),
    });

    const result = readInitialWorkspacesAndHomeApps();

    expect(result.homeApps).toEqual([]);
    expect(result.workspaces).toHaveLength(1);
    expect(result.workspaces[0]?.name).toBe('Home');
  });
});

describe('readSettings', () => {
  it('returns defaults for an unmigrated settings version', () => {
    mockStorage({
      'mw.settingsVersion.v1': '2',
      'mw.settings.v1': JSON.stringify({
        showIcons: true,
        greyscaleIcons: false,
        disableFriction: true,
      }),
    });

    expect(readSettings()).toEqual({
      showIcons: false,
      greyscaleIcons: true,
      disableFriction: false,
    });
  });

  it('parses valid booleans and falls back per field', () => {
    mockStorage({
      'mw.settingsVersion.v1': '3',
      'mw.settings.v1': JSON.stringify({
        showIcons: true,
        greyscaleIcons: 'yes',
        disableFriction: true,
      }),
    });

    expect(readSettings()).toEqual({
      showIcons: true,
      greyscaleIcons: true,
      disableFriction: true,
    });
  });
});

describe('writeHomeWorkspaceSortOrder', () => {
  it('persists the sort order under the workspace sort key', () => {
    writeHomeWorkspaceSortOrder('recent');

    expect(storage.setItemSync).toHaveBeenCalledWith('mw.homeWorkspaceSort.v1', 'recent');
  });
});
