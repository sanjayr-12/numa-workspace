import { createElement, type PropsWithChildren } from 'react';
import { render } from '@testing-library/react-native';

type StackConfig = {
  detachInactiveScreens?: boolean;
  screenOptions?: {
    animation?: string;
    cardStyle?: { backgroundColor?: string };
    headerShown?: boolean;
  };
};

const mockEnsureGestureHandlerModule = jest.fn();
const mockStackProps = jest.fn();

jest.mock('@/hooks/ensure-gesture-handler', () => ({
  ensureGestureHandlerModule: mockEnsureGestureHandlerModule,
}));
jest.mock('expo-font', () => ({
  useFonts: () => [true, null],
}));
jest.mock('expo-router', () => ({
  DarkTheme: { colors: { background: '#000000', border: '#222222' } },
  DefaultTheme: { colors: { background: '#ffffff', border: '#eeeeee' } },
  ThemeProvider: ({ children }: PropsWithChildren) => children,
  usePathname: () => '/',
  useRouter: () => ({ canDismiss: () => false, dismissTo: jest.fn() }),
}));
jest.mock('expo-router/js-stack', () => ({
  Stack: (props: unknown) => {
    mockStackProps(props);
    return null;
  },
}));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(),
  hideAsync: jest.fn(async () => {}),
}));
jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: PropsWithChildren) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: PropsWithChildren) => children,
  initialWindowMetrics: {},
}));
jest.mock('@/features/apps/apps-provider', () => ({
  AppsProvider: ({ children }: PropsWithChildren) => children,
  useApps: () => ({ ready: true }),
}));
jest.mock('@/features/apps/launcher', () => ({
  addListener: () => ({ remove: jest.fn() }),
  isNativeAvailable: false,
  refreshWindow: jest.fn(),
}));
jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceSettings: () => ({ theme: 'midnight' }),
  WorkspaceProvider: ({ children }: PropsWithChildren) => children,
  useWorkspaceBootstrap: () => ({ onboarded: false, hasContent: false }),
}));
jest.mock('@/hooks/use-route-refresh', () => ({
  useRouteRefresh: () => undefined,
}));

describe('root layout', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('initializes the gesture handler before the layout can render', () => {
    jest.requireActual('@/app/_layout');

    expect(mockEnsureGestureHandlerModule).toHaveBeenCalledTimes(1);
  });

  it('uses the plain view stack with no transition or screen detachment', async () => {
    const { default: RootLayout } =
      jest.requireActual<typeof import('@/app/_layout')>('@/app/_layout');

    await render(createElement(RootLayout));

    const props = mockStackProps.mock.calls[0]?.[0] as StackConfig | undefined;
    expect(props?.detachInactiveScreens).toBe(false);
    expect(props?.screenOptions?.animation).toBe('none');
    expect(props?.screenOptions?.headerShown).toBe(false);
    expect(props?.screenOptions?.cardStyle?.backgroundColor).toBe('#101319');
  });
});
