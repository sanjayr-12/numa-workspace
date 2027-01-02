import { fireEvent, render } from '@testing-library/react-native';

import SettingsScreen from '@/app/settings';
import type { Settings } from '@/features/workspaces/types';

const mockToggleIconStyle = jest.fn();
const mockSettings: Settings = {
  theme: 'dark',
  showIcons: false,
  greyscaleIcons: true,
  iconStyle: 'monochrome',
  disableFriction: true,
};

jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/features/preview/navigation', () => ({ backOrHome: jest.fn() }));
jest.mock('@/features/preview/environment', () => ({ isDemoMode: false }));
jest.mock('@/features/workspaces/components/theme-picker', () => ({ ThemePicker: () => null }));
jest.mock('@/features/updates/app-version', () => ({ getAppVersion: () => '1.0.0' }));
jest.mock('@/features/updates/release-notes', () => ({ getReleaseNotes: () => null }));
jest.mock('@/features/apps/launcher', () => ({
  addListener: jest.fn(() => ({ remove: jest.fn() })),
  getCachedLauncherStatus: () => ({ isDefault: true, isStale: false }),
  openHomeSettings: jest.fn(),
  refreshLauncherStatus: jest.fn(async () => ({ isDefault: true, isStale: false })),
  requestDefaultLauncher: jest.fn(),
}));
jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceSettings: () => mockSettings,
  useWorkspaceActions: () => ({
    toggleIcons: jest.fn(),
    toggleGreyscale: jest.fn(),
    toggleIconStyle: mockToggleIconStyle,
    toggleDisableFriction: jest.fn(),
  }),
}));

describe('SettingsScreen', () => {
  beforeEach(() => mockToggleIconStyle.mockClear());

  it('offers the accent workspace icon style as an opt-in switch', async () => {
    const screen = await render(<SettingsScreen />);
    const toggle = screen.getByLabelText('Accent workspace icons');

    expect(toggle.props.value).toBe(false);
    await fireEvent(toggle, 'valueChange', true);

    expect(mockToggleIconStyle).toHaveBeenCalledTimes(1);
  });
});
