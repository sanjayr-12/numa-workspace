import { act, renderHook } from '@testing-library/react-native';

import { useLayoutExport } from '@/features/workspaces/use-layout-export';
import { shareLayoutText } from '@/features/workspaces/layout-file-access';

jest.mock('@/features/apps/apps-provider', () => ({
  useApps: () => ({
    apps: [
      {
        packageName: 'com.example.chat',
        activityName: 'Chat.Main',
        label: 'Chat',
        isSystem: false,
      },
    ],
  }),
}));

jest.mock('@/features/updates/app-version', () => ({
  getAppVersion: () => '9.9.9',
}));

jest.mock('@/features/workspaces/layout-file-access', () => ({
  shareLayoutText: jest.fn(),
}));

let mockHome = {
  homeApps: ['com.example.chat'],
  homeSortOrder: 'custom',
  homeWorkspaceSortOrder: 'custom',
};
let mockWorkspaces = [
  {
    id: 'work',
    name: 'Work',
    icon: 'briefcase',
    sortOrder: 'az',
    appPackages: ['com.example.chat'],
    createdAt: 1,
  },
];
let mockShortcuts: { packageName: string; shortcutId: string; label: string }[] = [];

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceHome: () => mockHome,
  useWorkspaceFolders: () => mockWorkspaces,
  useWorkspaceShortcutItems: () => mockShortcuts,
}));

const shareMock = jest.mocked(shareLayoutText);

describe('useLayoutExport', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHome = {
      homeApps: ['com.example.chat'],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
    };
    mockWorkspaces = [
      {
        id: 'work',
        name: 'Work',
        icon: 'briefcase',
        sortOrder: 'az',
        appPackages: ['com.example.chat'],
        createdAt: 1,
      },
    ];
    mockShortcuts = [];
    shareMock.mockResolvedValue({ ok: true });
  });

  it('serializes the current layout and shares it', async () => {
    const { result, unmount } = await renderHook(() => useLayoutExport());

    expect(result.current.canExport).toBe(true);
    await act(() => result.current.exportLayout());

    expect(shareMock).toHaveBeenCalledTimes(1);
    const text = shareMock.mock.calls[0]?.[0] ?? '';
    const file = JSON.parse(text);
    expect(file).toMatchObject({
      format: 'numa-space-layout',
      version: 1,
      appVersion: '9.9.9',
      layout: {
        homeApps: ['com.example.chat'],
        homeSortOrder: 'custom',
        homeWorkspaceSortOrder: 'custom',
        workspaces: [
          {
            name: 'Work',
            icon: 'briefcase',
            sortOrder: 'az',
            createdAt: 1,
            apps: ['com.example.chat'],
          },
        ],
        apps: [{ packageName: 'com.example.chat', label: 'Chat' }],
      },
    });
    expect(file.layout.workspaces[0]).not.toHaveProperty('id');
    expect(result.current.error).toBeNull();
    await unmount();
  });

  it('does not export an empty layout and guards concurrent taps', async () => {
    mockHome = { ...mockHome, homeApps: [] };
    mockWorkspaces = [];
    const empty = await renderHook(() => useLayoutExport());
    expect(empty.result.current.canExport).toBe(false);
    await act(() => empty.result.current.exportLayout());
    expect(shareMock).not.toHaveBeenCalled();
    await empty.unmount();

    mockHome = { ...mockHome, homeApps: ['com.example.chat'] };
    mockWorkspaces = [
      {
        id: 'work',
        name: 'Work',
        icon: 'briefcase',
        sortOrder: 'az',
        appPackages: [],
        createdAt: 1,
      },
    ];
    let resolveShare: (value: { ok: true }) => void = () => {};
    shareMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveShare = resolve;
        })
    );

    const { result, unmount } = await renderHook(() => useLayoutExport());
    let first: Promise<void> = Promise.resolve();
    await act(() => {
      first = result.current.exportLayout();
      void result.current.exportLayout();
    });
    expect(shareMock).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveShare({ ok: true });
      await first;
    });
    await unmount();
  });

  it('maps sharing failures to visible messages', async () => {
    shareMock.mockResolvedValue({ ok: false, reason: 'unavailable' });
    const { result, unmount } = await renderHook(() => useLayoutExport());
    await act(() => result.current.exportLayout());
    expect(result.current.error).toBe('Sharing is not available on this device.');
    await unmount();

    shareMock.mockResolvedValue({ ok: false, reason: 'failed' });
    const failed = await renderHook(() => useLayoutExport());
    await act(() => failed.result.current.exportLayout());
    expect(failed.result.current.error).toBe('Unable to share the layout file.');
    await failed.unmount();
  });
});
