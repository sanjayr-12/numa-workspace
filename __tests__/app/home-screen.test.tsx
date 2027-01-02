import { act, fireEvent, render } from '@testing-library/react-native';
import { AppState, BackHandler, Dimensions, ScrollView } from 'react-native';

import WorkspaceHomeScreen from '@/app/index';
import { addListener, refreshWindow } from '@/features/apps/launcher';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canDismiss: () => false,
  dismissTo: jest.fn(),
};

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  return {
    useRouter: () => mockRouter,
    useFocusEffect: (effect: () => void | (() => void)) => {
      React.useEffect(() => effect(), [effect]);
    },
  };
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));

jest.mock('@/hooks/use-theme', () => {
  const theme = {
    background: '#ffffff',
    backgroundElement: '#f0f0f3',
    backgroundSelected: '#e0e1e6',
    text: '#000000',
    textSecondary: '#60646c',
    textTertiary: '#9ca1a8',
    border: '#e8e8ec',
    accent: '#3c87f7',
    onAccent: '#ffffff',
    scrim: 'rgba(0,0,0,0.45)',
  };
  return { useTheme: () => theme, useWorkspaceIconStyle: () => 'monochrome' };
});

jest.mock('@/hooks/use-arrange-shake', () => ({
  useArrangeShake: () => ({ value: 0 }),
}));

jest.mock('@/components/home-arrange-view', () => ({
  HomeArrangeView: () => null,
}));

jest.mock('@/components/battery-indicator', () => ({
  BatteryIndicator: () => null,
}));

jest.mock('@/features/challenge/components/challenge-gate', () => ({
  ChallengeGate: () => null,
}));

jest.mock('@/features/apps/apps-provider', () => {
  const apps = [
    {
      packageName: 'com.example.home',
      activityName: 'com.example.home.Main',
      label: 'Home App',
      isSystem: false,
    },
    {
      packageName: 'com.example.work',
      activityName: 'com.example.work.Main',
      label: 'Work App',
      isSystem: false,
    },
  ];
  return {
    useApps: () => ({
      apps,
      appsByPackage: new Map(apps.map((app) => [app.packageName, app])),
      ready: true,
    }),
  };
});

jest.mock('@/features/apps/use-app-actions', () => {
  const actions = {
    menuItemId: null,
    target: null,
    shortcuts: [],
    showMenuFor: jest.fn(),
    clearMenu: jest.fn(),
    openActions: jest.fn(),
    closeActions: jest.fn(),
    openTargetApp: jest.fn(),
    openTargetShortcut: jest.fn(),
    openTargetInfo: jest.fn(),
  };
  return { useAppActions: () => actions };
});

jest.mock('@/features/apps/use-battery', () => ({
  useBatteryStatus: () => null,
}));

jest.mock('@/features/apps/use-date-label', () => {
  const date = { label: 'Sunday, December 27', refresh: jest.fn() };
  return { useDateLabel: () => date };
});

jest.mock('@/features/updates/use-app-update', () => {
  const update = {
    update: null,
    restart: jest.fn(),
    download: jest.fn(),
    isApplying: false,
    isDownloading: false,
    isRestarting: false,
    downloadProgress: null,
  };
  return { useAppUpdate: () => update };
});

const mockHomeState = {
  homeApps: ['com.example.home'],
  homeSortOrder: 'custom',
  homeWorkspaceSortOrder: 'custom',
};
let mockFolders: {
  id: string;
  name: string;
  icon: 'briefcase';
  appPackages: string[];
  sortOrder: 'custom';
}[] = [];
const mockBootstrapState = { onboarded: true, hasContent: true, setupComplete: true };

jest.mock('@/features/workspaces/workspace-provider', () => {
  const settings = {
    showIcons: false,
    greyscaleIcons: true,
    iconStyle: 'monochrome',
    disableFriction: true,
  };
  const actions = {
    reorderHomeApps: jest.fn(),
    reorderWorkspaces: jest.fn(),
    setHomeSortOrder: jest.fn(),
    setHomeWorkspaceSortOrder: jest.fn(),
    removeHomeApp: jest.fn(),
    addHomeShortcut: jest.fn(),
    addHomeApp: jest.fn(),
    addWorkspaceApp: jest.fn(),
  };
  return {
    useWorkspaceHome: () => mockHomeState,
    useWorkspaceFolders: () => mockFolders,
    useWorkspaceShortcutItems: () => [],
    useWorkspaceSettings: () => settings,
    useWorkspaceBootstrap: () => mockBootstrapState,
    useWorkspaceActions: () => actions,
  };
});

jest.mock('@/features/apps/launcher', () => ({
  addListener: jest.fn(() => ({ remove: jest.fn() })),
  getCachedLauncherStatus: () => ({ isDefault: true, isStale: false }),
  isNativeAvailable: true,
  launchApp: jest.fn(async () => true),
  launchAppOrShortcut: jest.fn(async () => true),
  NativeClockView: null,
  openCalendar: jest.fn(async () => true),
  openCamera: jest.fn(async () => true),
  openClock: jest.fn(async () => true),
  openDialer: jest.fn(async () => true),
  openSearch: jest.fn(async () => true),
  refreshWindow: jest.fn(),
  refreshLauncherStatus: jest.fn(async () => ({ isDefault: true, isStale: false })),
}));

describe('WorkspaceHomeScreen', () => {
  beforeEach(() => {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
    mockRouter.push.mockClear();
    mockRouter.replace.mockClear();
    mockHomeState.homeApps = ['com.example.home'];
    mockHomeState.homeSortOrder = 'custom';
    mockHomeState.homeWorkspaceSortOrder = 'custom';
    mockFolders = [
      {
        id: 'ws-1',
        name: 'Work',
        icon: 'briefcase',
        appPackages: ['com.example.work'],
        sortOrder: 'custom',
      },
    ];
    mockBootstrapState.onboarded = true;
    mockBootstrapState.hasContent = true;
    mockBootstrapState.setupComplete = true;
    jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
    jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove: jest.fn() });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders Home with workspace tiles and home apps at startup', async () => {
    const screen = await render(<WorkspaceHomeScreen />);

    expect(screen.getByText('Work')).toBeTruthy();
    expect(screen.getAllByText('Home App').length).toBeGreaterThan(0);
  }, 15_000);

  it('requests a redraw only when a swipe settles on a different page', async () => {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
    jest.mocked(refreshWindow).mockClear();
    const screen = await render(<WorkspaceHomeScreen />);
    const settle = (x: number) =>
      fireEvent(screen.getByTestId('home-pager'), 'momentumScrollEnd', {
        nativeEvent: { contentOffset: { x, y: 0 } },
      });
    const width = Dimensions.get('window').width;
    await settle(0);
    expect(refreshWindow).not.toHaveBeenCalled();
    await settle(width);
    await settle(width);
    expect(refreshWindow).toHaveBeenCalledTimes(1);
    await settle(0);
    expect(refreshWindow).toHaveBeenCalledTimes(2);
  });

  it.each(['active', 'background'])(
    'handles a Home intent while %s without a page change',
    async (state) => {
      Object.defineProperty(AppState, 'currentState', { configurable: true, value: state });
      jest.mocked(addListener).mockClear();
      jest.mocked(refreshWindow).mockClear();
      await render(<WorkspaceHomeScreen />);
      const home = jest.mocked(addListener).mock.calls.find(([name]) => name === 'onHomePressed');
      if (!home) throw new Error('Missing Home listener');
      await act(() => (home[1] as () => void)());
      expect(refreshWindow).toHaveBeenCalledTimes(state === 'active' ? 1 : 0);
    }
  );

  it('realigns a swipe interrupted before the first momentum event on resume', async () => {
    const scroll = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    const screen = await render(<WorkspaceHomeScreen />);
    await fireEvent(screen.getByTestId('home-pager'), 'scrollBeginDrag');
    const changes = jest
      .mocked(AppState.addEventListener)
      .mock.calls.filter(([event]) => event === 'change');
    expect(changes.length).toBeGreaterThan(0);
    const emit = (state: 'background' | 'active') =>
      act(() => {
        for (const [, listener] of changes) (listener as (value: string) => void)(state);
      });
    await emit('background');
    scroll.mockClear();
    await emit('active');
    expect(scroll).toHaveBeenCalledWith({ x: 0, animated: false });
    scroll.mockClear();
    await emit('active');
    expect(scroll).not.toHaveBeenCalled();
  });

  it('does not request a redraw when a page settles while backgrounded', async () => {
    Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'background' });
    jest.mocked(refreshWindow).mockClear();
    const screen = await render(<WorkspaceHomeScreen />);

    await fireEvent(screen.getByTestId('home-pager'), 'momentumScrollEnd', {
      nativeEvent: {
        contentOffset: { x: Dimensions.get('window').width, y: 0 },
      },
    });

    expect(refreshWindow).not.toHaveBeenCalled();
  });

  it('opens Welcome before showing Home on first launch', async () => {
    mockBootstrapState.onboarded = false;
    mockBootstrapState.setupComplete = false;
    const screen = await render(<WorkspaceHomeScreen />);
    expect(mockRouter.replace).toHaveBeenCalledWith('/onboarding');
    expect(screen.queryByTestId('home-pager')).toBeNull();
  });

  it('offers Add apps and New workspace only when setup is complete and Home is empty', async () => {
    mockHomeState.homeApps = [];
    mockFolders = [];
    mockBootstrapState.hasContent = false;
    const screen = await render(<WorkspaceHomeScreen />);

    expect(screen.queryByText(/What would you like on Home/)).toBeNull();
    await fireEvent.press(screen.getByLabelText('Add apps'));
    expect(mockRouter.push).toHaveBeenCalledWith('/picker');
    await fireEvent.press(screen.getByLabelText('New workspace'));
    expect(mockRouter.push).toHaveBeenCalledWith('/workspace/new');
  });

  it.each([
    ['a Home app', ['com.example.home'], []],
    [
      'a workspace',
      [],
      [
        {
          id: 'ws-1',
          name: 'Work',
          icon: 'briefcase' as const,
          appPackages: ['com.example.work'],
          sortOrder: 'custom' as const,
        },
      ],
    ],
  ])('hides the empty setup helpers once %s exists', async (_label, homeApps, folders) => {
    mockHomeState.homeApps = homeApps;
    mockFolders = folders;
    const screen = await render(<WorkspaceHomeScreen />);

    expect(screen.queryByLabelText('Add apps')).toBeNull();
    expect(screen.queryByLabelText('New workspace')).toBeNull();
  });

  it('resumes incomplete first-run setup without showing manual setup helpers', async () => {
    mockHomeState.homeApps = [];
    mockFolders = [];
    mockBootstrapState.setupComplete = false;
    const screen = await render(<WorkspaceHomeScreen />);

    expect(mockRouter.replace).toHaveBeenCalledWith('/starter');
    expect(screen.queryByLabelText('Add apps')).toBeNull();
    expect(screen.getByLabelText('No apps yet. Tap to add.')).toBeTruthy();
  });
});
