import { act, renderHook } from '@testing-library/react-native';

import {
  readDemoInitialized,
  readDemoLayout,
  readInitialWorkspacesAndHomeApps,
  readOnboarded,
  readSettings,
  readSetupComplete,
  readShortcutItems,
  writeDemoInitialized,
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
  useWorkspaceHome,
  useWorkspaceFolders,
} from '@/features/workspaces/workspace-provider';

jest.mock('@/features/demo/demo', () => ({ isDemoMode: true }));

jest.mock('@/features/workspaces/repository', () => ({
  createWorkspace: jest.fn(),
  readDemoInitialized: jest.fn(),
  readDemoLayout: jest.fn(),
  readInitialWorkspacesAndHomeApps: jest.fn(),
  readOnboarded: jest.fn(),
  readSettings: jest.fn(),
  readSetupComplete: jest.fn(),
  readShortcutItems: jest.fn(),
  writeDemoInitialized: jest.fn(),
  writeHomeApps: jest.fn(),
  writeHomeSortOrder: jest.fn(),
  writeHomeWorkspaceSortOrder: jest.fn(),
  writeOnboarded: jest.fn(),
  writeSettings: jest.fn(),
  writeSetupComplete: jest.fn(),
  writeShortcutItems: jest.fn(),
  writeWorkspaces: jest.fn(),
}));

const readInitialMock = jest.mocked(readInitialWorkspacesAndHomeApps);
const readSettingsMock = jest.mocked(readSettings);
const readOnboardedMock = jest.mocked(readOnboarded);
const readSetupCompleteMock = jest.mocked(readSetupComplete);
const readShortcutItemsMock = jest.mocked(readShortcutItems);
const readDemoInitializedMock = jest.mocked(readDemoInitialized);
const readDemoLayoutMock = jest.mocked(readDemoLayout);
const writeDemoInitializedMock = jest.mocked(writeDemoInitialized);
const writeHomeAppsMock = jest.mocked(writeHomeApps);
const writeWorkspacesMock = jest.mocked(writeWorkspaces);
const writeShortcutItemsMock = jest.mocked(writeShortcutItems);

const settings: Settings = {
  showIcons: false,
  greyscaleIcons: true,
  disableFriction: true,
};

const demoWork: Workspace = {
  id: 'demo-work',
  name: 'Work',
  icon: 'briefcase',
  sortOrder: 'custom',
  appPackages: ['demo.slack'],
  createdAt: 1,
};

describe('WorkspaceProvider Expo demo controls', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    readInitialMock.mockReturnValue({
      homeApps: ['demo.gmail'],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [demoWork],
    });
    readSettingsMock.mockReturnValue({ settings, needsInitialWrite: false });
    readOnboardedMock.mockReturnValue(true);
    readSetupCompleteMock.mockReturnValue(true);
    readShortcutItemsMock.mockReturnValue([]);
    readDemoLayoutMock.mockReturnValue({
      homeApps: ['demo.gmail'],
      workspaces: [demoWork],
    });
  });

  it('writes the initial demo layout and marker after the first frame', async () => {
    readDemoInitializedMock.mockReturnValue(false);

    const { unmount } = await renderHook(() => useWorkspaceHome(), {
      wrapper: WorkspaceProvider,
    });

    expect(writeHomeAppsMock).toHaveBeenCalledWith(['demo.gmail']);
    expect(writeWorkspacesMock).toHaveBeenCalledWith([demoWork]);
    expect(writeDemoInitializedMock).toHaveBeenCalledTimes(1);
    await unmount();
  });

  it('clears the preview layout and restores the demo defaults on reset', async () => {
    readDemoInitializedMock.mockReturnValue(true);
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
    });

    expect(result.current.home.homeApps).toEqual([]);
    expect(result.current.workspaces).toEqual([]);
    expect(writeHomeAppsMock).toHaveBeenLastCalledWith([]);
    expect(writeWorkspacesMock).toHaveBeenLastCalledWith([]);

    await act(() => {
      result.current.actions.resetDemoLayout();
    });

    expect(result.current.home.homeApps).toEqual(['demo.gmail']);
    expect(result.current.workspaces).toEqual([demoWork]);
    expect(writeHomeAppsMock).toHaveBeenLastCalledWith(['demo.gmail']);
    expect(writeWorkspacesMock).toHaveBeenLastCalledWith([demoWork]);
    expect(writeShortcutItemsMock).not.toHaveBeenCalled();
  });
});
