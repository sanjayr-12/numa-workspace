import { Animated, AppState } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

import OnboardingScreen from '@/app/onboarding';

const mockReplace = jest.fn();
let mockReduced = false;
let mockBack = false;
let mockDone: (result: { finished: boolean }) => void;
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => mockReduced }));
const mockCompleteOnboarding = jest.fn();
let mockSetupComplete = false;

jest.mock('expo-router', () => ({
  useFocusEffect: jest.requireActual('react').useEffect,
  useRouter: () => ({ replace: mockReplace, canDismiss: () => false }),
  useLocalSearchParams: () => (mockBack ? { back: '1' } : {}),
}));

jest.mock('@/features/preview/environment', () => ({ isDemoMode: false }));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({ accent: '#1b68d4', border: '#e8e8ec', textSecondary: '#60646c' }),
  useWorkspaceIconStyle: () => 'monochrome',
}));

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceSettings: () => ({ theme: 'dark' }),
  useWorkspaceActions: () => ({
    completeOnboarding: mockCompleteOnboarding,
  }),
  useWorkspaceBootstrap: () => ({ setupComplete: mockSetupComplete }),
}));

describe('OnboardingScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetupComplete = false;
    mockReduced = false;
    mockBack = false;
    AppState.currentState = 'active';
    jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() });
    jest.spyOn(Animated, 'timing').mockImplementation(() => ({
      start: (callback) => {
        if (callback) mockDone = callback;
      },
      stop: jest.fn(),
      reset: jest.fn(),
    }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows Continue only after the introduction finishes', async () => {
    const screen = await render(<OnboardingScreen />);
    expect(screen.getByText('Welcome')).toBeTruthy();
    expect(screen.getByText(/folders called workspaces/)).toBeTruthy();
    expect(screen.queryByText('No app tracking')).toBeNull();
    expect(screen.queryByLabelText('Midnight theme')).toBeNull();
    expect(screen.queryByLabelText('Continue')).toBeNull();
    await act(() => mockDone({ finished: true }));
    await fireEvent.press(screen.getByLabelText('Continue'));
    expect(mockCompleteOnboarding).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/starter', params: {} });
  });

  it('does not delay Continue with reduced motion', async () => {
    mockReduced = true;
    const screen = await render(<OnboardingScreen />);
    expect(screen.getByLabelText('Continue')).toBeTruthy();
  });

  it('keeps Continue available if the animation is interrupted', async () => {
    const screen = await render(<OnboardingScreen />);
    await act(() => mockDone({ finished: false }));
    expect(screen.getByLabelText('Continue')).toBeTruthy();
  });

  it('skips the fade on Back from setup', async () => {
    mockBack = true;
    const screen = await render(<OnboardingScreen />);
    expect(screen.getByLabelText('Continue')).toBeTruthy();
  });

  it('returns to Home when setup is already complete', async () => {
    mockSetupComplete = true;
    const screen = await render(<OnboardingScreen />);
    await fireEvent.press(screen.getByLabelText('Back to Home'));
    expect(mockReplace).toHaveBeenCalledWith('/');
  });
});
