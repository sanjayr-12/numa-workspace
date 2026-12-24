import { act, render, renderHook } from '@testing-library/react-native';

import {
  readInitialWorkspacesAndHomeApps,
  readOnboarded,
  readSettings,
  readShortcutItems,
  writeHomeApps,
  writeHomeSortOrder,
  writeHomeWorkspaceSortOrder,
  writeOnboarded,
  writeSettings,
  writeShortcutItems,
  writeWorkspaces,
} from '@/features/workspaces/repository';
import type { Settings, Workspace } from '@/features/workspaces/types';
import {
  WorkspaceProvider,
  useWorkspaceActions,
  useWorkspaceBootstrap,
  useWorkspaceHome,
  useWorkspaceSettings,
} from '@/features/workspaces/workspace-provider';

jest.mock('@/features/workspaces/repository', () => ({
  createWorkspace: jest.fn(),
  readInitialWorkspacesAndHomeApps: jest.fn(),
  readOnboarded: jest.fn(),
  readSettings: jest.fn(),
  readShortcutItems: jest.fn(),
  writeHomeApps: jest.fn(),
  writeHomeSortOrder: jest.fn(),
  writeHomeWorkspaceSortOrder: jest.fn(),
  writeOnboarded: jest.fn(),
  writeSettings: jest.fn(),
  writeShortcutItems: jest.fn(),
  writeWorkspaces: jest.fn(),
}));

const readInitial = jest.mocked(readInitialWorkspacesAndHomeApps);
const readSettingsMock = jest.mocked(readSettings);
const readOnboardedMock = jest.mocked(readOnboarded);
const readShortcutsMock = jest.mocked(readShortcutItems);
const writeSettingsMock = jest.mocked(writeSettings);
const writeHomeAppsMock = jest.mocked(writeHomeApps);
const writeHomeSortOrderMock = jest.mocked(writeHomeSortOrder);
const writeHomeWorkspaceSortOrderMock = jest.mocked(writeHomeWorkspaceSortOrder);
const writeWorkspacesMock = jest.mocked(writeWorkspaces);
const writeShortcutsMock = jest.mocked(writeShortcutItems);
const writeOnboardedMock = jest.mocked(writeOnboarded);

const settings: Settings = {
  showIcons: false,
  greyscaleIcons: true,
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
});
