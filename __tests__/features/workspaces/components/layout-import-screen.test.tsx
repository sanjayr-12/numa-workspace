import { act, fireEvent, render } from '@testing-library/react-native';

import { LayoutImportScreen } from '@/features/workspaces/components/layout-import-screen';
import { pickLayoutText } from '@/features/workspaces/layout-file-access';

jest.mock('@/features/apps/apps-provider', () => ({ useApps: () => mockAppsState }));
jest.mock('@/features/workspaces/layout-file-access', () => ({ pickLayoutText: jest.fn() }));
jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceHome: () => mockHome,
  useWorkspaceFolders: () => mockWorkspaces,
  useWorkspaceActions: () => ({ importLayout: mockImportLayout }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));

const installedApps = [
  {
    packageName: 'com.example.chat',
    activityName: 'Chat.Main',
    label: 'Chat',
    isSystem: false,
  },
  {
    packageName: 'com.example.mail',
    activityName: 'Mail.Main',
    label: 'Mail',
    isSystem: false,
  },
];

let mockAppsState = {
  apps: installedApps,
  appsByPackage: new Map(installedApps.map((app) => [app.packageName, app])),
  ready: true,
};
let mockHome = {
  homeApps: [] as string[],
  homeSortOrder: 'custom',
  homeWorkspaceSortOrder: 'custom',
};
let mockWorkspaces: {
  id: string;
  name: string;
  icon: 'folder';
  sortOrder: 'custom';
  appPackages: string[];
  createdAt: number;
}[] = [];
const mockImportLayout = jest.fn();
const pickMock = jest.mocked(pickLayoutText);
const onBack = jest.fn();
const onApplied = jest.fn();

function layoutText(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    format: 'numa-space-layout',
    version: 1,
    layout: {
      homeApps: ['com.example.chat', 'com.example.missing'],
      homeSortOrder: 'za',
      homeWorkspaceSortOrder: 'recent',
      workspaces: [
        {
          name: 'Social',
          icon: 'message',
          sortOrder: 'az',
          createdAt: 100,
          apps: ['com.example.chat', 'com.example.mail'],
        },
      ],
      shortcuts: [],
      apps: [{ packageName: 'com.example.missing', label: 'Missing' }],
      ...overrides,
    },
  });
}

async function renderScreen() {
  return render(<LayoutImportScreen onBack={onBack} onApplied={onApplied} />);
}

async function pressAndFlush(label: string) {
  await fireEvent.press(screen.getByLabelText(label));
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

let screen: Awaited<ReturnType<typeof renderScreen>>;

describe('LayoutImportScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAppsState = {
      apps: installedApps,
      appsByPackage: new Map(installedApps.map((app) => [app.packageName, app])),
      ready: true,
    };
    mockHome = { homeApps: [], homeSortOrder: 'custom', homeWorkspaceSortOrder: 'custom' };
    mockWorkspaces = [];
    pickMock.mockReset();
  });

  it('chooses a file, shows the resolved preview, and imports it once', async () => {
    mockHome = {
      homeApps: ['com.example.current'],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
    };
    pickMock.mockResolvedValue({ status: 'picked', text: layoutText() });
    screen = await renderScreen();

    expect(screen.getByText(/Choose a layout file shared with you/)).toBeTruthy();
    await pressAndFlush('Choose file');

    expect(screen.getByText('Pinned on Home')).toBeTruthy();
    expect(screen.getByText('1 of 2 apps here · Chat')).toBeTruthy();
    expect(screen.getByText('Workspaces · 1')).toBeTruthy();
    expect(screen.getByText('Social')).toBeTruthy();
    expect(screen.getByText('2 apps · Chat, Mail')).toBeTruthy();
    expect(
      screen.getByText('1 app is not installed here and stays hidden until installed.')
    ).toBeTruthy();
    expect(screen.getByText(/Importing replaces your current Home apps/)).toBeTruthy();
    expect(screen.getByLabelText('Choose another file')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Replace layout'));
    await fireEvent.press(screen.getByLabelText('Replace layout'));
    await act(async () => {
      await Promise.resolve();
    });

    expect(mockImportLayout).toHaveBeenCalledTimes(1);
    expect(onApplied).toHaveBeenCalledTimes(1);
    expect(mockImportLayout.mock.calls[0]?.[0]).toMatchObject({
      homeApps: ['com.example.chat', 'com.example.missing'],
      homeSortOrder: 'za',
      homeWorkspaceSortOrder: 'recent',
      workspaces: [
        {
          name: 'Social',
          icon: 'message',
          sortOrder: 'az',
          appPackages: ['com.example.chat', 'com.example.mail'],
          createdAt: 100,
        },
      ],
    });
    expect(mockImportLayout.mock.calls[0]?.[0].workspaces[0].id.length).toBeGreaterThan(0);
  });

  it('uses Import layout wording for an empty current Home', async () => {
    pickMock.mockResolvedValue({ status: 'picked', text: layoutText() });
    screen = await renderScreen();
    await pressAndFlush('Choose file');

    expect(screen.queryByText(/Importing replaces/)).toBeNull();
    expect(screen.getByLabelText('Import layout')).toBeTruthy();
  });

  it('shows missing and warning notices and still allows importing with no installed apps', async () => {
    mockAppsState = { apps: [], appsByPackage: new Map(), ready: true };
    pickMock.mockResolvedValue({
      status: 'picked',
      text: layoutText({
        homeApps: ['com.example.missing', 42, 'com.example.chat'],
        workspaces: [{ name: 'Social', icon: 'message', sortOrder: 'custom', apps: [] }],
      }),
    });
    screen = await renderScreen();
    await pressAndFlush('Choose file');

    expect(screen.getByText('Some entries in this file were skipped.')).toBeTruthy();
    expect(screen.getByText('0 of 2 apps here')).toBeTruthy();
    expect(
      screen.getByText('2 apps are not installed here and stay hidden until installed.')
    ).toBeTruthy();
    expect(screen.getByLabelText('Import layout')).toBeTruthy();
  });

  it.each([
    [
      { status: 'error' as const, reason: 'too-large' as const },
      'This layout file is too large to import.',
    ],
    [{ status: 'picked' as const, text: '{broken' }, "This file is damaged or can't be read."],
    [
      { status: 'picked' as const, text: '{"something":"else"}' },
      "This file isn't a Numa Space layout.",
    ],
    [
      {
        status: 'picked' as const,
        text: JSON.stringify({ format: 'numa-space-layout', version: 2, layout: {} }),
      },
      'This layout was made with a newer version of Numa Space.',
    ],
    [
      {
        status: 'picked' as const,
        text: JSON.stringify({
          format: 'numa-space-layout',
          version: 1,
          layout: { homeApps: [], workspaces: [] },
        }),
      },
      'This layout has no Home apps or workspaces.',
    ],
    [
      { status: 'error' as const, reason: 'unreadable' as const },
      "This file is damaged or can't be read.",
    ],
  ])('shows an error for %j without importing', async (pickResult, message) => {
    pickMock.mockResolvedValue(pickResult);
    screen = await renderScreen();
    await pressAndFlush('Choose file');

    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByLabelText('Choose another file')).toBeTruthy();
    expect(mockImportLayout).not.toHaveBeenCalled();
  });

  it('keeps the previous state when the picker is canceled', async () => {
    pickMock.mockResolvedValue({ status: 'canceled' });
    screen = await renderScreen();
    await pressAndFlush('Choose file');

    expect(screen.getByText(/Choose a layout file shared with you/)).toBeTruthy();
    expect(screen.getByLabelText('Choose file')).toBeTruthy();
    expect(mockImportLayout).not.toHaveBeenCalled();
  });

  it('waits for app readiness and disables confirmation', async () => {
    mockAppsState = { apps: [], appsByPackage: new Map(), ready: false };
    pickMock.mockResolvedValue({ status: 'picked', text: layoutText() });
    screen = await renderScreen();

    expect(screen.getByText('Checking your apps…')).toBeTruthy();
    expect(screen.getByLabelText('Choose file').props.accessibilityState.disabled).toBe(true);
    await pressAndFlush('Choose file');
    expect(pickMock).not.toHaveBeenCalled();
  });

  it('lets the user choose another file after a preview or error', async () => {
    pickMock.mockResolvedValueOnce({ status: 'picked', text: layoutText() });
    pickMock.mockResolvedValueOnce({ status: 'error', reason: 'too-large' });
    screen = await renderScreen();
    await pressAndFlush('Choose file');
    expect(screen.getByText('Social')).toBeTruthy();

    await pressAndFlush('Choose another file');
    expect(screen.getByText('This layout file is too large to import.')).toBeTruthy();
    expect(screen.getByLabelText('Choose another file')).toBeTruthy();
  });

  it('ignores a picker result that arrives after unmount', async () => {
    let resolvePick: (value: { status: 'picked'; text: string }) => void = () => {};
    pickMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePick = resolve;
        })
    );
    screen = await renderScreen();
    await fireEvent.press(screen.getByLabelText('Choose file'));
    await act(async () => {
      await Promise.resolve();
    });
    await screen.unmount();

    await act(async () => {
      resolvePick({ status: 'picked', text: layoutText() });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockImportLayout).not.toHaveBeenCalled();
    expect(onApplied).not.toHaveBeenCalled();
  });
});
