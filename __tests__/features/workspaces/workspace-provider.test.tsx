import { act, render, renderHook } from '@testing-library/react-native';

import {
  readDemoLayout,
  readInitialWorkspacesAndHomeApps,
  readOnboarded,
  readSettings,
  readSetupComplete,
  readShortcutItems,
  writeHomeApps,
  writeHomeSortOrder,
  writeHomeWorkspaceSortOrder,
  writeOnboarded,
  writeSettings,
  writeSetupComplete,
  writeShortcutItems,
  writeWorkspaces,
} from '@/features/workspaces/repository';
import type { Settings, Workspace } from '@/features/workspaces/types';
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
  readInitialWorkspacesAndHomeApps: jest.fn(),
  readOnboarded: jest.fn(),
  readSettings: jest.fn(),
  readSetupComplete: jest.fn(),
  readShortcutItems: jest.fn(),
  writeHomeApps: jest.fn(),
  writeHomeSortOrder: jest.fn(),
  writeHomeWorkspaceSortOrder: jest.fn(),
  writeOnboarded: jest.fn(),
  writeSettings: jest.fn(),
  writeSetupComplete: jest.fn(),
  writeShortcutItems: jest.fn(),
  writeWorkspaces: jest.fn(),
}));

const readInitial = jest.mocked(readInitialWorkspacesAndHomeApps);
const readSettingsMock = jest.mocked(readSettings);
const readOnboardedMock = jest.mocked(readOnboarded);
const readSetupCompleteMock = jest.mocked(readSetupComplete);
const readDemoLayoutMock = jest.mocked(readDemoLayout);
const readShortcutsMock = jest.mocked(readShortcutItems);
const writeSettingsMock = jest.mocked(writeSettings);
const writeSetupCompleteMock = jest.mocked(writeSetupComplete);
const writeHomeAppsMock = jest.mocked(writeHomeApps);
const writeHomeSortOrderMock = jest.mocked(writeHomeSortOrder);
const writeHomeWorkspaceSortOrderMock = jest.mocked(writeHomeWorkspaceSortOrder);
const writeWorkspacesMock = jest.mocked(writeWorkspaces);
const writeShortcutsMock = jest.mocked(writeShortcutItems);
const writeOnboardedMock = jest.mocked(writeOnboarded);

const settings: Settings = {
  showIcons: false,
  theme: 'dark' as const,
  greyscaleIcons: true,
  iconStyle: 'monochrome',
  disableFriction: true,
};

const workspace: Workspace = {
  id: 'work',
  name: 'Work',
  icon: 'folder',
  sortOrder: 'custom',
  appPackages: ['com.example.app'],
  createdAt: 1,
};

describe('WorkspaceProvider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    readInitial.mockReturnValue({
      homeApps: ['com.example.app'],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [workspace],
    });
    readSettingsMock.mockReturnValue({ settings, needsInitialWrite: false });
    readOnboardedMock.mockReturnValue(false);
    readSetupCompleteMock.mockReturnValue(true);
    readDemoLayoutMock.mockReturnValue({ homeApps: [], workspaces: [] });
    readShortcutsMock.mockReturnValue([]);
  });

  it('writes only settings during a version migration, then persists changed slices', async () => {
    readSettingsMock.mockReturnValue({ settings, needsInitialWrite: true });

    const { result, unmount } = await renderHook(
      () => ({
        settings: useWorkspaceSettings(),
        actions: useWorkspaceActions(),
      }),
      { wrapper: WorkspaceProvider }
    );

    expect(writeSettingsMock).toHaveBeenCalledTimes(1);
    expect(writeSettingsMock).toHaveBeenCalledWith(settings);
    expect(writeHomeAppsMock).not.toHaveBeenCalled();
    expect(writeHomeSortOrderMock).not.toHaveBeenCalled();
    expect(writeHomeWorkspaceSortOrderMock).not.toHaveBeenCalled();
    expect(writeWorkspacesMock).not.toHaveBeenCalled();
    expect(writeShortcutsMock).not.toHaveBeenCalled();
    expect(writeOnboardedMock).not.toHaveBeenCalled();

    await act(() => {
      result.current.actions.toggleIcons();
    });

    expect(writeSettingsMock).toHaveBeenCalledTimes(2);
    expect(writeSettingsMock).toHaveBeenLastCalledWith({ ...settings, showIcons: true });
    expect(writeHomeAppsMock).not.toHaveBeenCalled();
    await unmount();
  });

  it('persists a palette once and preserves unrelated preferences', async () => {
    const { result } = await renderHook(() => useWorkspaceActions(), {
      wrapper: WorkspaceProvider,
    });
    await act(() => result.current.setTheme('midnight'));
    await act(() => result.current.setTheme('midnight'));
    expect(writeSettingsMock).toHaveBeenCalledTimes(1);
    expect(writeSettingsMock).toHaveBeenCalledWith({ ...settings, theme: 'midnight' });
    expect(writeHomeAppsMock).not.toHaveBeenCalled();
    expect(writeWorkspacesMock).not.toHaveBeenCalled();
  });

  it('persists the accent workspace icon choice without changing the color palette', async () => {
    const { result } = await renderHook(
      () => ({ settings: useWorkspaceSettings(), actions: useWorkspaceActions() }),
      { wrapper: WorkspaceProvider }
    );

    await act(() => result.current.actions.toggleIconStyle());

    expect(result.current.settings).toEqual({ ...settings, iconStyle: 'accent' });
    expect(writeSettingsMock).toHaveBeenCalledWith({ ...settings, iconStyle: 'accent' });
    expect(result.current.settings.theme).toBe('dark');
  });

  it('does not write anything on launch when settings are already current', async () => {
    const { unmount } = await renderHook(() => useWorkspaceSettings(), {
      wrapper: WorkspaceProvider,
    });

    expect(writeSettingsMock).not.toHaveBeenCalled();
    expect(writeHomeAppsMock).not.toHaveBeenCalled();
    expect(writeWorkspacesMock).not.toHaveBeenCalled();
    expect(writeShortcutsMock).not.toHaveBeenCalled();
    expect(writeOnboardedMock).not.toHaveBeenCalled();
    await unmount();
  });

  it('preserves unavailable home items and shortcut metadata when reordering visible items', async () => {
    const visibleShortcutKey = 'shortcut:com.example.app:pinned';
    const hiddenShortcutKey = 'shortcut:com.example.missing:ghost';
    const shortcut = {
      packageName: 'com.example.app',
      shortcutId: 'pinned',
      label: 'Pinned',
    };
    readInitial.mockReturnValue({
      homeApps: [
        'com.example.hidden',
        'com.example.first',
        visibleShortcutKey,
        'com.example.second',
        hiddenShortcutKey,
      ],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [workspace],
    });
    readShortcutsMock.mockReturnValue([shortcut]);

    const { result, unmount } = await renderHook(
      () => ({
        home: useWorkspaceHome(),
        shortcuts: useWorkspaceShortcutItems(),
        actions: useWorkspaceActions(),
      }),
      { wrapper: WorkspaceProvider }
    );

    await act(() => {
      result.current.actions.reorderHomeApps([
        'com.example.second',
        visibleShortcutKey,
        'com.example.first',
      ]);
    });

    expect(result.current.home.homeApps).toEqual([
      'com.example.hidden',
      'com.example.second',
      visibleShortcutKey,
      'com.example.first',
      hiddenShortcutKey,
    ]);
    expect(result.current.home.homeSortOrder).toBe('custom');
    expect(result.current.shortcuts).toEqual([shortcut]);
    expect(writeHomeAppsMock).toHaveBeenCalledWith([
      'com.example.hidden',
      'com.example.second',
      visibleShortcutKey,
      'com.example.first',
      hiddenShortcutKey,
    ]);
    expect(writeShortcutsMock).not.toHaveBeenCalled();
    await unmount();
  });

  it('preserves unavailable workspace items and shortcut metadata when reordering visible items', async () => {
    const visibleShortcutKey = 'shortcut:com.example.app:pinned';
    const hiddenShortcutKey = 'shortcut:com.example.missing:ghost';
    const shortcut = {
      packageName: 'com.example.app',
      shortcutId: 'pinned',
      label: 'Pinned',
    };
    const populatedWorkspace: Workspace = {
      ...workspace,
      appPackages: [
        'com.example.hidden',
        'com.example.first',
        visibleShortcutKey,
        'com.example.second',
        hiddenShortcutKey,
      ],
    };
    readInitial.mockReturnValue({
      homeApps: [],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [populatedWorkspace],
    });
    readShortcutsMock.mockReturnValue([shortcut]);

    const { result, unmount } = await renderHook(
      () => ({
        workspaces: useWorkspaceFolders(),
        shortcuts: useWorkspaceShortcutItems(),
        actions: useWorkspaceActions(),
      }),
      { wrapper: WorkspaceProvider }
    );

    await act(() => {
      result.current.actions.reorderWorkspaceApps('work', [
        'com.example.second',
        visibleShortcutKey,
        'com.example.first',
      ]);
    });

    expect(result.current.workspaces[0].appPackages).toEqual([
      'com.example.hidden',
      'com.example.second',
      visibleShortcutKey,
      'com.example.first',
      hiddenShortcutKey,
    ]);
    expect(result.current.workspaces[0].sortOrder).toBe('custom');
    expect(result.current.shortcuts).toEqual([shortcut]);
    expect(writeWorkspacesMock).toHaveBeenCalledWith([
      {
        ...populatedWorkspace,
        appPackages: [
          'com.example.hidden',
          'com.example.second',
          visibleShortcutKey,
          'com.example.first',
          hiddenShortcutKey,
        ],
      },
    ]);
    expect(writeShortcutsMock).not.toHaveBeenCalled();
    await unmount();
  });

  it('rejects workspace reorders containing duplicate IDs', async () => {
    const secondWorkspace: Workspace = {
      ...workspace,
      id: 'personal',
      name: 'Personal',
      createdAt: 2,
    };
    readInitial.mockReturnValue({
      homeApps: [],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'az',
      workspaces: [workspace, secondWorkspace],
    });

    const { result, unmount } = await renderHook(
      () => ({
        workspaces: useWorkspaceFolders(),
        home: useWorkspaceHome(),
        actions: useWorkspaceActions(),
      }),
      { wrapper: WorkspaceProvider }
    );

    await act(() => {
      result.current.actions.reorderWorkspaces(['work', 'work']);
    });

    expect(result.current.workspaces).toEqual([workspace, secondWorkspace]);
    expect(result.current.home.homeWorkspaceSortOrder).toBe('az');
    expect(writeWorkspacesMock).not.toHaveBeenCalled();
    expect(writeHomeWorkspaceSortOrderMock).not.toHaveBeenCalled();
    await unmount();
  });

  it('keeps settings and bootstrap consumers out of home-data re-renders', async () => {
    let actions: ReturnType<typeof useWorkspaceActions> | null = null;
    let settingsRenders = 0;
    let homeRenders = 0;
    let bootstrapRenders = 0;

    function ActionsProbe() {
      actions = useWorkspaceActions();
      return null;
    }

    function SettingsProbe() {
      useWorkspaceSettings();
      settingsRenders += 1;
      return null;
    }

    function HomeProbe() {
      useWorkspaceHome();
      homeRenders += 1;
      return null;
    }

    function BootstrapProbe() {
      useWorkspaceBootstrap();
      bootstrapRenders += 1;
      return null;
    }

    const { unmount } = await render(
      <WorkspaceProvider>
        <ActionsProbe />
        <SettingsProbe />
        <HomeProbe />
        <BootstrapProbe />
      </WorkspaceProvider>
    );

    expect(settingsRenders).toBe(1);
    expect(homeRenders).toBe(1);
    expect(bootstrapRenders).toBe(1);

    await act(() => {
      actions?.addHomeApp('com.example.second');
    });

    expect(homeRenders).toBe(2);
    expect(settingsRenders).toBe(1);
    expect(bootstrapRenders).toBe(1);
    expect(writeHomeAppsMock).toHaveBeenCalledTimes(1);
    expect(writeSettingsMock).not.toHaveBeenCalled();
    await unmount();
  });

  it('completes manual setup without changing either layout slice', async () => {
    readInitial.mockReturnValue({
      homeApps: [],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [],
    });
    readSetupCompleteMock.mockReturnValue(false);

    const { result, unmount } = await renderHook(
      () => ({
        bootstrap: useWorkspaceBootstrap(),
        actions: useWorkspaceActions(),
      }),
      { wrapper: WorkspaceProvider }
    );

    expect(result.current.bootstrap.setupComplete).toBe(false);
    await act(() => {
      result.current.actions.completeManualSetup();
    });

    expect(result.current.bootstrap).toMatchObject({
      setupComplete: true,
      hasContent: false,
    });
    expect(writeSetupCompleteMock).toHaveBeenCalledWith(true);
    expect(writeHomeAppsMock).not.toHaveBeenCalled();
    expect(writeWorkspacesMock).not.toHaveBeenCalled();
    expect(writeSettingsMock).not.toHaveBeenCalled();
    await unmount();
  });

  it('applies a setup draft atomically and clears layout metadata', async () => {
    readInitial.mockReturnValue({
      homeApps: [],
      homeSortOrder: 'az',
      homeWorkspaceSortOrder: 'za',
      workspaces: [],
    });
    readSetupCompleteMock.mockReturnValue(false);
    readShortcutsMock.mockReturnValue([
      { packageName: 'com.example.old', shortcutId: 'pinned', label: 'Pinned' },
    ]);

    const social: Workspace = {
      id: 'starter-social',
      name: 'Social',
      icon: 'message',
      sortOrder: 'az',
      appPackages: ['com.example.chat', 'com.example.mail'],
      createdAt: 10,
    };
    const { result, unmount } = await renderHook(
      () => ({
        bootstrap: useWorkspaceBootstrap(),
        home: useWorkspaceHome(),
        workspaces: useWorkspaceFolders(),
        shortcuts: useWorkspaceShortcutItems(),
        actions: useWorkspaceActions(),
      }),
      { wrapper: WorkspaceProvider }
    );

    await act(() => {
      result.current.actions.applySetup({
        homeApps: ['com.example.home'],
        workspaces: [social],
      });
    });

    expect(result.current.bootstrap.setupComplete).toBe(true);
    expect(result.current.home).toEqual({
      homeApps: ['com.example.home'],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
    });
    expect(result.current.workspaces).toEqual([social]);
    expect(result.current.shortcuts).toEqual([]);
    expect(writeHomeAppsMock).toHaveBeenCalledWith(['com.example.home']);
    expect(writeWorkspacesMock).toHaveBeenCalledWith([social]);
    expect(writeShortcutsMock).toHaveBeenCalledWith([]);
    expect(writeHomeSortOrderMock).toHaveBeenCalledWith('custom');
    expect(writeHomeWorkspaceSortOrderMock).toHaveBeenCalledWith('custom');
    expect(writeSetupCompleteMock).toHaveBeenCalledWith(true);
    await unmount();
  });

  it('rejects invalid setup drafts without writing or replacing state', async () => {
    readInitial.mockReturnValue({
      homeApps: [],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [],
    });
    readSetupCompleteMock.mockReturnValue(false);

    const { result, unmount } = await renderHook(
      () => ({
        bootstrap: useWorkspaceBootstrap(),
        home: useWorkspaceHome(),
        actions: useWorkspaceActions(),
      }),
      { wrapper: WorkspaceProvider }
    );

    await act(() => {
      result.current.actions.applySetup({
        homeApps: ['com.example.duplicate', 'com.example.duplicate'],
        workspaces: [
          {
            ...workspace,
            id: 'duplicate',
          },
          {
            ...workspace,
            id: 'duplicate',
          },
        ],
      });
      result.current.actions.applySetup({
        homeApps: ['com.example.fine'],
        workspaces: [{ ...workspace, name: ' Untrimmed' }],
      });
    });

    expect(result.current.bootstrap.setupComplete).toBe(false);
    expect(result.current.home.homeApps).toEqual([]);
    expect(writeHomeAppsMock).not.toHaveBeenCalled();
    expect(writeWorkspacesMock).not.toHaveBeenCalled();
    expect(writeSetupCompleteMock).not.toHaveBeenCalled();
    await unmount();
  });

  it('keeps Expo-only layout controls inert outside demo mode', async () => {
    const { result, unmount } = await renderHook(
      () => ({
        home: useWorkspaceHome(),
        workspaces: useWorkspaceFolders(),
        actions: useWorkspaceActions(),
      }),
      { wrapper: WorkspaceProvider }
    );

    await act(() => {
      result.current.actions.clearDemoLayout();
      result.current.actions.resetDemoLayout();
    });

    expect(result.current.home.homeApps).toEqual(['com.example.app']);
    expect(result.current.workspaces).toEqual([workspace]);
    expect(writeHomeAppsMock).not.toHaveBeenCalled();
    expect(writeWorkspacesMock).not.toHaveBeenCalled();
    await unmount();
  });
});
