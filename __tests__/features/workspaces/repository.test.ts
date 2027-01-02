import Storage from 'expo-sqlite/kv-store';

import {
  readCachedInstalledApps,
  readInitialWorkspacesAndHomeApps,
  readSettings,
  readSetupComplete,
  readShortcutItems,
  writeCachedInstalledApps,
  writeHomeWorkspaceSortOrder,
  writeSetupComplete,
  writeShortcutItems,
} from '@/features/workspaces/repository';

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: jest.fn(),
    setItemSync: jest.fn(),
  },
}));

jest.mock('@/features/preview/environment', () => ({ isDemoMode: false }));
jest.mock('@/features/preview/fixtures', () => ({
  DEMO_HOME_APPS: [],
  DEMO_WORKSPACES: [],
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

describe('setup completion state', () => {
  it('distinguishes a virgin install from an install that already has saved layout keys', () => {
    mockStorage({});
    expect(readSetupComplete()).toBe(false);

    mockStorage({ 'mw.homeApps.v1': '[]' });
    expect(readSetupComplete()).toBe(true);

    mockStorage({ 'mw.workspaces.v1': '[]' });
    expect(readSetupComplete()).toBe(true);
  });

  it('honours an explicit setup value over legacy inference', () => {
    mockStorage({ 'mw.setup.v1': 'false', 'mw.homeApps.v1': '[]' });
    expect(readSetupComplete()).toBe(false);

    mockStorage({ 'mw.setup.v1': 'true' });
    expect(readSetupComplete()).toBe(true);
  });

  it('persists completion under the versioned setup key', () => {
    writeSetupComplete(true);
    expect(storage.setItemSync).toHaveBeenCalledWith('mw.setup.v1', 'true');
  });
});

describe('readSettings', () => {
  it.each(['light', 'midnight', 'dark'])('restores the %s theme', (theme) => {
    mockStorage({ 'mw.settingsVersion.v1': '6', 'mw.settings.v1': JSON.stringify({ theme }) });
    expect(readSettings().settings.theme).toBe(theme);
  });
  it('keeps v4 preferences when adding a fixed black theme', () => {
    const old = { showIcons: true, greyscaleIcons: false, disableFriction: false };
    mockStorage({ 'mw.settingsVersion.v1': '4', 'mw.settings.v1': JSON.stringify(old) });
    expect(readSettings()).toEqual({
      settings: { ...old, theme: 'dark', iconStyle: 'monochrome' },
      needsInitialWrite: true,
    });
  });

  it('keeps v5 preferences and restores monochrome workspace icons by default', () => {
    const old = {
      theme: 'midnight',
      showIcons: true,
      greyscaleIcons: false,
      disableFriction: false,
    } as const;
    mockStorage({ 'mw.settingsVersion.v1': '5', 'mw.settings.v1': JSON.stringify(old) });

    expect(readSettings()).toEqual({
      settings: { ...old, iconStyle: 'monochrome' },
      needsInitialWrite: true,
    });
  });

  it('returns defaults and needsInitialWrite for an unmigrated version with one version read', () => {
    mockStorage({
      'mw.settingsVersion.v1': '3',
      'mw.settings.v1': JSON.stringify({
        showIcons: true,
        greyscaleIcons: false,
        disableFriction: false,
      }),
    });

    expect(readSettings()).toEqual({
      settings: {
        theme: 'dark',
        showIcons: false,
        greyscaleIcons: true,
        iconStyle: 'monochrome',
        disableFriction: true,
      },
      needsInitialWrite: true,
    });
    expect(storage.getItemSync).toHaveBeenCalledTimes(1);
    expect(storage.getItemSync).toHaveBeenCalledWith('mw.settingsVersion.v1');
  });

  it('parses valid booleans and falls back per field without requesting an initial write', () => {
    mockStorage({
      'mw.settingsVersion.v1': '6',
      'mw.settings.v1': JSON.stringify({
        showIcons: true,
        greyscaleIcons: 'yes',
        iconStyle: 'accent',
        disableFriction: false,
      }),
    });

    expect(readSettings()).toEqual({
      settings: {
        theme: 'dark',
        showIcons: true,
        greyscaleIcons: true,
        iconStyle: 'accent',
        disableFriction: false,
      },
      needsInitialWrite: false,
    });
    expect(storage.getItemSync).toHaveBeenCalledTimes(2);
  });
});

describe('writeHomeWorkspaceSortOrder', () => {
  it('persists the sort order under the workspace sort key', () => {
    writeHomeWorkspaceSortOrder('recent');

    expect(storage.setItemSync).toHaveBeenCalledWith('mw.homeWorkspaceSort.v1', 'recent');
  });
});

describe('installed apps snapshot', () => {
  const gmail = {
    packageName: 'com.example.gmail',
    activityName: 'com.example.gmail.MainActivity',
    label: 'Gmail',
    isSystem: false,
  };
  const clock = {
    packageName: 'com.example.clock',
    activityName: 'com.example.clock.Clock',
    label: 'Clock',
    isSystem: true,
  };

  it('reads valid apps and drops malformed or duplicate entries', () => {
    mockStorage({
      'mw.installedApps.v1': JSON.stringify([
        gmail,
        { packageName: 'com.example.broken', label: 'Broken' },
        clock,
        { ...gmail, label: 'Duplicate Gmail' },
        null,
      ]),
    });

    expect(readCachedInstalledApps()).toEqual([gmail, clock]);
  });

  it('keeps valid app categories and omits unknown or missing values', () => {
    mockStorage({
      'mw.installedApps.v1': JSON.stringify([
        { ...gmail, applicationCategory: 'social' },
        { ...clock, applicationCategory: 'not-a-category' },
        { ...gmail, packageName: 'com.example.legacy', applicationCategory: undefined },
      ]),
    });

    expect(readCachedInstalledApps()).toEqual([
      { ...gmail, applicationCategory: 'social' },
      clock,
      { ...gmail, packageName: 'com.example.legacy' },
    ]);
  });

  it('falls back to an empty list when the snapshot is corrupt', () => {
    mockStorage({ 'mw.installedApps.v1': '{"not":"an array"}' });
    expect(readCachedInstalledApps()).toEqual([]);

    mockStorage({ 'mw.installedApps.v1': '{' });
    expect(readCachedInstalledApps()).toEqual([]);
  });

  it('writes non-empty snapshots and never erases the cache with an empty list', () => {
    writeCachedInstalledApps([gmail, clock]);
    expect(storage.setItemSync).toHaveBeenCalledWith(
      'mw.installedApps.v1',
      JSON.stringify([gmail, clock])
    );

    storage.setItemSync.mockClear();
    writeCachedInstalledApps([]);
    expect(storage.setItemSync).not.toHaveBeenCalled();
  });
});

describe('shortcut item metadata', () => {
  const compose = {
    packageName: 'com.example.mail',
    shortcutId: 'compose',
    label: 'Compose',
  };

  it('reads valid shortcuts and drops malformed or duplicate entries', () => {
    mockStorage({
      'mw.shortcutItems.v1': JSON.stringify([
        compose,
        { packageName: 'com.example.broken', shortcutId: 'x' },
        { ...compose, label: 'Duplicate Compose' },
        null,
      ]),
    });

    expect(readShortcutItems()).toEqual([compose]);
  });

  it('falls back to an empty list when stored shortcuts are corrupt', () => {
    mockStorage({ 'mw.shortcutItems.v1': '{' });
    expect(readShortcutItems()).toEqual([]);

    mockStorage({ 'mw.shortcutItems.v1': '{}' });
    expect(readShortcutItems()).toEqual([]);
  });

  it('writes shortcut metadata under its own key', () => {
    writeShortcutItems([compose]);

    expect(storage.setItemSync).toHaveBeenCalledWith(
      'mw.shortcutItems.v1',
      JSON.stringify([compose])
    );
  });
});
