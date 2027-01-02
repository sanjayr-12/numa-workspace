import { act, fireEvent, render } from '@testing-library/react-native';

import OptionsScreen from '@/app/options';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockExportLayout = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => true,
    canDismiss: () => true,
    dismissTo: jest.fn(),
  }),
}));

jest.mock('@/features/preview/components/preview-options', () => ({
  PreviewOptions: () => null,
}));

jest.mock('@/features/apps/apps-provider', () => ({
  useApps: () => ({
    apps: [],
    appsByPackage: new Map(),
    ready: true,
  }),
}));

jest.mock('@/features/workspaces/use-layout-export', () => ({
  useLayoutExport: () => ({
    exportLayout: mockExportLayout,
    canExport: true,
    error: null,
  }),
}));

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceFolders: () => [
    {
      id: 'work',
      name: 'Work',
      icon: 'briefcase',
      sortOrder: 'custom',
      appPackages: ['com.example.chat', 'com.example.missing'],
      createdAt: 1,
    },
  ],
  useWorkspaceShortcutItems: () => [],
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));

describe('OptionsScreen layout actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('wires import navigation, export, and resolved workspace app counts', async () => {
    const screen = await render(<OptionsScreen />);

    expect(screen.getByText('Work')).toBeTruthy();
    expect(screen.getByLabelText('Edit Work, 0 apps')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Import layout'));
    expect(mockPush).toHaveBeenCalledWith('/layout/import');

    await act(() => {
      fireEvent.press(screen.getByLabelText('Export layout'));
    });
    expect(mockExportLayout).toHaveBeenCalledTimes(1);
  });
});
