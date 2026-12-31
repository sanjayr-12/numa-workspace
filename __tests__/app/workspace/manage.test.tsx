import { fireEvent, render } from '@testing-library/react-native';

import ManageWorkspaceScreen from '@/app/workspace/manage';

const mockSetWorkspaceApps = jest.fn();
const mockWorkspace = {
  id: 'ws-1',
  name: 'Work',
  icon: 'folder',
  appPackages: [
    'com.example.installed',
    'com.example.missing',
    'shortcut:com.example.installed:stale',
    'shortcut:com.example.installed:compose',
  ],
  sortOrder: 'custom',
  createdAt: 0,
};
const mockShortcuts = [
  { packageName: 'com.example.installed', shortcutId: 'compose', label: 'Compose' },
];
const mockAppsByPackage = new Map([
  [
    'com.example.installed',
    {
      packageName: 'com.example.installed',
      activityName: 'com.example.installed.Main',
      label: 'Installed',
      isSystem: false,
    },
  ],
]);
let mockReady = false;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ workspaceId: 'ws-1' }),
  useRouter: () => ({
    back: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => true,
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));

jest.mock('@/hooks/use-theme', () => {
  const theme = {
    backgroundElement: '#f0f0f3',
    text: '#000000',
    textTertiary: '#9ca1a8',
    border: '#e8e8ec',
    accent: '#3c87f7',
    onAccent: '#ffffff',
  };
  return { useTheme: () => theme };
});

jest.mock('@/hooks/use-keyboard-height', () => ({
  useKeyboardHeight: () => 0,
}));

jest.mock('@/components/workspace-icon-picker', () => ({
  WorkspaceIconPicker: () => null,
}));

jest.mock('@/features/apps/apps-provider', () => ({
  useApps: () => ({
    appsByPackage: mockAppsByPackage,
    ready: mockReady,
  }),
}));

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceFolders: () => [mockWorkspace],
  useWorkspaceShortcutItems: () => mockShortcuts,
  useWorkspaceActions: () => ({
    updateWorkspace: jest.fn(),
    deleteWorkspace: jest.fn(),
    setWorkspaceApps: mockSetWorkspaceApps,
  }),
}));

describe('ManageWorkspaceScreen', () => {
  beforeEach(() => {
    mockReady = false;
    mockSetWorkspaceApps.mockReset();
  });

  it('does not offer unavailable-app removal before the app index is ready', async () => {
    const screen = await render(<ManageWorkspaceScreen />);

    expect(screen.queryByLabelText('Remove unavailable apps')).toBeNull();
    expect(screen.queryByText(/not installed/)).toBeNull();
  });

  it('flags missing apps and shortcuts without metadata, and removes only unavailable items', async () => {
    mockReady = true;
    const screen = await render(<ManageWorkspaceScreen />);

    expect(screen.getByText('2 apps in this workspace are not installed.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Remove unavailable apps'));

    expect(mockSetWorkspaceApps).toHaveBeenCalledWith('ws-1', [
      'com.example.installed',
      'shortcut:com.example.installed:compose',
    ]);
  });
});
