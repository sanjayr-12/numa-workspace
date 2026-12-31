const mockEnsureGestureHandlerModule = jest.fn();

jest.mock('@/hooks/ensure-gesture-handler', () => ({
  ensureGestureHandlerModule: mockEnsureGestureHandlerModule,
}));
jest.mock('expo-font', () => ({}));
jest.mock('expo-router', () => ({}));
jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(),
  hideAsync: jest.fn(async () => {}),
}));
jest.mock('expo-status-bar', () => ({}));
jest.mock('react-native-gesture-handler', () => ({}));
jest.mock('react-native-safe-area-context', () => ({}));
jest.mock('@/features/apps/apps-provider', () => ({}));
jest.mock('@/features/apps/launcher', () => ({}));
jest.mock('@/features/workspaces/workspace-provider', () => ({}));
jest.mock('@/hooks/use-route-refresh', () => ({}));

describe('root layout startup', () => {
  it('initializes the gesture handler before the layout can render', () => {
    jest.requireActual('@/app/_layout');

    expect(mockEnsureGestureHandlerModule).toHaveBeenCalledTimes(1);
  });
});
