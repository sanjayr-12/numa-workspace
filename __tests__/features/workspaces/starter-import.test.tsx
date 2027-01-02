import { act, fireEvent, render } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import { StarterSetup } from '@/features/workspaces/components/starter-setup';

let mockImportProps: { onBack?: () => void; onApplied?: () => void } = {};

jest.mock('@/features/workspaces/components/layout-import-screen', () => ({
  LayoutImportScreen: (props: { onBack?: () => void; onApplied?: () => void }) => {
    mockImportProps = props;
    const React = jest.requireActual('react');
    const { Text } = jest.requireActual('react-native');
    return React.createElement(Text, null, 'Import screen');
  },
}));

const baseApps = [
  {
    packageName: 'com.example.chat',
    activityName: 'Chat.Main',
    label: 'Chat',
    isSystem: false,
    applicationCategory: 'social',
  },
];

jest.mock('@/features/apps/apps-provider', () => ({
  useApps: () => ({
    apps: baseApps,
    appsByPackage: new Map(baseApps.map((app) => [app.packageName, app])),
    ready: true,
  }),
}));

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceSettings: () => ({ theme: 'dark' }),
  useWorkspaceActions: () => ({
    setTheme: jest.fn(),
    applySetup: jest.fn(),
    completeManualSetup: jest.fn(),
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));
jest.mock('@/hooks/use-keyboard-height', () => ({
  useKeyboardHeight: () => 0,
}));

const onDone = jest.fn();

describe('StarterSetup layout import', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockImportProps = {};
    jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({
      remove: jest.fn(),
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('opens the import screen from Choose a layout and returns to choices on back', async () => {
    const screen = await render(<StarterSetup onDone={onDone} />);

    expect(screen.getByText('Choose a layout')).toBeTruthy();
    expect(screen.getByText('Use a layout file shared with you.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Import layout'));

    expect(screen.getByText('Import screen')).toBeTruthy();
    await act(() => mockImportProps.onBack?.());
    expect(screen.getByText('Choose a layout')).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('finishes starter setup when the import is applied', async () => {
    const screen = await render(<StarterSetup onDone={onDone} />);
    await fireEvent.press(screen.getByLabelText('Import layout'));

    await act(() => mockImportProps.onApplied?.());
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
