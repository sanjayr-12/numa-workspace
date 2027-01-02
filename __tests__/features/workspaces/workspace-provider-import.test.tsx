import { act, renderHook } from '@testing-library/react-native';

import {
  readInitialWorkspaceState,
  writeHomeApps,
  writeHomeSortOrder,
  writeHomeWorkspaceSortOrder,
  writeOnboarded,
  writeSettings,
  writeSetupComplete,
  writeShortcutItems,
  writeWorkspaces,
} from '@/features/workspaces/repository';
import type { ImportedLayout, Settings, Workspace } from '@/features/workspaces/types';
import {
  WorkspaceProvider,
  useWorkspaceActions,
  useWorkspaceBootstrap,
  useWorkspaceFolders,
  useWorkspaceHome,
  useWorkspaceSettings,
  useWorkspaceShortcutItems,
} from '@/features/workspaces/workspace-provider';

jest.mock('@/features/preview/environment', () => ({ isDemoMode: false }));

jest.mock('@/features/workspaces/repository', () => ({
  createWorkspace: jest.fn(),
  readDemoLayout: jest.fn(),
  readInitialWorkspaceState: jest.fn(),
  writeHomeApps: jest.fn(),
  writeHomeSortOrder: jest.fn(),
  writeHomeWorkspaceSortOrder: jest.fn(),
  writeOnboarded: jest.fn(),
  writeSettings: jest.fn(),
  writeSetupComplete: jest.fn(),
  writeShortcutItems: jest.fn(),
  writeWorkspaces: jest.fn(),
}));

const readInitialMock = jest.mocked(readInitialWorkspaceState);
const writeHomeAppsMock = jest.mocked(writeHomeApps);
const writeHomeSortOrderMock = jest.mocked(writeHomeSortOrder);
const writeHomeWorkspaceSortOrderMock = jest.mocked(writeHomeWorkspaceSortOrder);
const writeOnboardedMock = jest.mocked(writeOnboarded);
const writeSettingsMock = jest.mocked(writeSettings);
const writeSetupCompleteMock = jest.mocked(writeSetupComplete);
const writeShortcutItemsMock = jest.mocked(writeShortcutItems);
const writeWorkspacesMock = jest.mocked(writeWorkspaces);

const settings: Settings = {
  theme: 'midnight',
  showIcons: false,
  greyscaleIcons: true,
  iconStyle: 'monochrome',
  disableFriction: true,
};

const currentWorkspace: Workspace = {
  id: 'current',
  name: 'Current',
  icon: 'folder',
  sortOrder: 'custom',
  appPackages: ['com.example.current'],
  createdAt: 1,
};

const imported: ImportedLayout = {
  homeApps: ['com.example.chat', 'shortcut:com.example.chat:compose'],
  homeSortOrder: 'za',
  homeWorkspaceSortOrder: 'recent',
  workspaces: [
    {
      id: 'imported-work',
      name: 'Work',
      icon: 'briefcase',
      sortOrder: 'az',
      appPackages: ['com.example.chat', 'com.example.missing'],
      createdAt: 100,
    },
  ],
  shortcutItems: [{ packageName: 'com.example.chat', shortcutId: 'compose', label: 'Compose' }],
};

function initialSnapshot(overrides: Partial<ReturnType<typeof readInitialWorkspaceState>> = {}) {
  return {
    homeApps: ['com.example.current'],
    homeSortOrder: 'custom' as const,
    homeWorkspaceSortOrder: 'custom' as const,
    workspaces: [currentWorkspace],
    shortcutItems: [],
    settings,
    needsInitialWrite: false,
    onboarded: false,
    setupComplete: false,
    ...overrides,
  };
}

describe('WorkspaceProvider importLayout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    readInitialMock.mockReturnValue(initialSnapshot());
  });

  it('replaces the layout atomically and persists only changed slices', async () => {
    const { result, unmount } = await renderHook(
      () => ({
        home: useWorkspaceHome(),
        workspaces: useWorkspaceFolders(),
        shortcuts: useWorkspaceShortcutItems(),
        settings: useWorkspaceSettings(),
        bootstrap: useWorkspaceBootstrap(),
        actions: useWorkspaceActions(),
      }),
      { wrapper: WorkspaceProvider }
    );

    await act(() => {
      result.current.actions.importLayout(imported);
    });

    expect(result.current.home).toEqual({
      homeApps: imported.homeApps,
      homeSortOrder: 'za',
      homeWorkspaceSortOrder: 'recent',
    });
    expect(result.current.workspaces).toEqual(imported.workspaces);
    expect(result.current.shortcuts).toEqual(imported.shortcutItems);
    expect(result.current.settings).toEqual(settings);
    expect(result.current.bootstrap.onboarded).toBe(false);
    expect(result.current.bootstrap.setupComplete).toBe(true);

    expect(writeHomeAppsMock).toHaveBeenCalledWith(imported.homeApps);
    expect(writeHomeSortOrderMock).toHaveBeenCalledWith('za');
    expect(writeHomeWorkspaceSortOrderMock).toHaveBeenCalledWith('recent');
    expect(writeWorkspacesMock).toHaveBeenCalledWith(imported.workspaces);
    expect(writeShortcutItemsMock).toHaveBeenCalledWith(imported.shortcutItems);
    expect(writeSetupCompleteMock).toHaveBeenCalledWith(true);
    expect(writeSettingsMock).not.toHaveBeenCalled();
    expect(writeOnboardedMock).not.toHaveBeenCalled();
    await unmount();
  });

  it('rejects an invalid imported layout without changing state or writing', async () => {
    const { result, unmount } = await renderHook(
      () => ({
        home: useWorkspaceHome(),
        workspaces: useWorkspaceFolders(),
        actions: useWorkspaceActions(),
      }),
      { wrapper: WorkspaceProvider }
    );

    await act(() => {
      result.current.actions.importLayout({ ...imported, shortcutItems: [] });
    });

    expect(result.current.home.homeApps).toEqual(['com.example.current']);
    expect(result.current.workspaces).toEqual([currentWorkspace]);
    expect(writeHomeAppsMock).not.toHaveBeenCalled();
    expect(writeWorkspacesMock).not.toHaveBeenCalled();
    expect(writeSetupCompleteMock).not.toHaveBeenCalled();
    await unmount();
  });

  it('is a no-op when the imported layout matches the current state', async () => {
    readInitialMock.mockReturnValue(
      initialSnapshot({
        homeApps: imported.homeApps,
        homeSortOrder: 'za',
        homeWorkspaceSortOrder: 'recent',
        workspaces: imported.workspaces,
        shortcutItems: imported.shortcutItems,
        setupComplete: true,
      })
    );
    const { result, unmount } = await renderHook(() => useWorkspaceActions(), {
      wrapper: WorkspaceProvider,
    });

    await act(() => {
      result.current.importLayout(imported);
    });

    expect(writeHomeAppsMock).not.toHaveBeenCalled();
    expect(writeWorkspacesMock).not.toHaveBeenCalled();
    expect(writeShortcutItemsMock).not.toHaveBeenCalled();
    expect(writeSetupCompleteMock).not.toHaveBeenCalled();
    await unmount();
  });
});
