import { fireEvent, render } from '@testing-library/react-native';

import OnboardingScreen from '@/app/onboarding';

const mockReplace = jest.fn();
const mockCompleteOnboarding = jest.fn();
let mockSetupComplete = false;

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('@/features/demo/demo', () => ({ isDemoMode: false }));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ accent: '#1b68d4', border: '#e8e8ec', textSecondary: '#60646c' }),
}));

jest.mock('@/features/apps/launcher', () => ({
  addListener: () => ({ remove: jest.fn() }),
  getCachedLauncherStatus: () => ({ isDefault: false, isStale: false }),
  openHomeSettings: jest.fn(async () => true),
  refreshLauncherStatus: jest.fn(async () => ({ isDefault: false, isStale: false })),
  requestDefaultLauncher: jest.fn(async () => {}),
}));

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceActions: () => ({ completeOnboarding: mockCompleteOnboarding }),
  useWorkspaceBootstrap: () => ({ setupComplete: mockSetupComplete }),
}));

describe('OnboardingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetupComplete = false;
    jest.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('explains Home gestures and workspaces before continuing to starter setup', async () => {
    const screen = await render(<OnboardingScreen />);

    expect(screen.getByText('How Home works')).toBeTruthy();
    expect(screen.getByText(/A workspace is a folder of apps on Home/)).toBeTruthy();
    expect(screen.getByText(/Swipe left for All apps, or swipe up to search/)).toBeTruthy();
    expect(screen.getByText('Safe with UPI & banking')).toBeTruthy();
    expect(screen.queryByText(/returns to your workspace/)).toBeNull();

    await fireEvent.press(screen.getByLabelText('Continue'));
    expect(mockCompleteOnboarding).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/starter',
      params: {},
    });
  });

  it('returns to Home when setup is already complete', async () => {
    mockSetupComplete = true;
    const screen = await render(<OnboardingScreen />);

    await fireEvent.press(screen.getByLabelText('Continue'));
    expect(mockReplace).toHaveBeenCalledWith('/');
  });
});
