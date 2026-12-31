import { fireEvent, render } from '@testing-library/react-native';
import { AppState, BackHandler, Dimensions } from 'react-native';

import WorkspaceHomeScreen from '@/app/index';
import { refreshWindow } from '@/features/apps/launcher';

jest.mock('expo-router', () => {
  const React = jest.requireActual('react');
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canDismiss: () => false,
    dismissTo: jest.fn(),
  };
  return {
    useRouter: () => router,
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
  return { useTheme: () => theme };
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

jest.mock('@/features/workspaces/workspace-provider', () => {
  const home = {
    homeApps: ['com.example.home'],
    homeSortOrder: 'custom',
    homeWorkspaceSortOrder: 'custom',
  };
  const folders = [
    {
      id: 'ws-1',
      name: 'Work',
      icon: 'briefcase',
      appPackages: ['com.example.work'],
      sortOrder: 'custom',
    },
  ];
  const settings = { showIcons: false, greyscaleIcons: true, disableFriction: true };
  const bootstrap = { onboarded: true, hasContent: true };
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
    useWorkspaceHome: () => home,
    useWorkspaceFolders: () => folders,
    useWorkspaceShortcutItems: () => [],
    useWorkspaceSettings: () => settings,
    useWorkspaceBootstrap: () => bootstrap,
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
});
