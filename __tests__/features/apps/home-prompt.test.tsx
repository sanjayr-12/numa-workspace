import { fireEvent, render } from '@testing-library/react-native';

import { HomePrompt } from '@/features/apps/components/home-prompt';
import { openHomeSettings, requestDefaultLauncher } from '@/features/apps/launcher';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    text: '#ffffff',
    textSecondary: '#b0b4ba',
    backgroundElement: '#212225',
    accent: '#2d72d9',
  }),
}));

jest.mock('@/features/preview/environment', () => ({ isDemoMode: false }));

jest.mock('@/features/apps/launcher', () => ({
  openHomeSettings: jest.fn(async () => {}),
  requestDefaultLauncher: jest.fn(async () => {}),
}));

describe('HomePrompt', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the compact set-home row and sets the default', async () => {
    const refresh = jest.fn();
    const onDismiss = jest.fn();
    const screen = await render(
      <HomePrompt refresh={refresh} stale={false} onDismiss={onDismiss} />
    );

    expect(screen.getByText('Set as default Home')).toBeTruthy();
    expect(screen.getByText('Set')).toBeTruthy();
    expect(screen.getByLabelText('Not now')).toBeTruthy();
    expect(screen.queryByText('Make Numa Space your Home')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Set as default home screen'));
    expect(requestDefaultLauncher).toHaveBeenCalledTimes(1);
    expect(openHomeSettings).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText('Not now'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('opens Android Home settings when the role is stale', async () => {
    const refresh = jest.fn();
    const screen = await render(<HomePrompt refresh={refresh} stale onDismiss={jest.fn()} />);

    await fireEvent.press(screen.getByLabelText('Open Home settings'));
    expect(openHomeSettings).toHaveBeenCalledTimes(1);
    expect(requestDefaultLauncher).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
