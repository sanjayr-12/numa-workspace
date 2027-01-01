import { act, render } from '@testing-library/react-native';

import StarterScreen from '@/app/starter';

const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
const mockCanDismiss = jest.fn(() => true);
let mockSetupComplete = true;
let mockStarterProps: { onDone?: () => void } = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({
    replace: mockReplace,
    canDismiss: mockCanDismiss,
    dismissTo: mockDismissTo,
  }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('@/features/preview/environment', () => ({ isDemoMode: false }));

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceBootstrap: () => ({ setupComplete: mockSetupComplete }),
}));

jest.mock('@/features/workspaces/components/starter-setup', () => ({
  StarterSetup: (props: { onDone: () => void }) => {
    mockStarterProps = props;
    const React = jest.requireActual('react');
    const { Text } = jest.requireActual('react-native');
    return React.createElement(Text, null, 'Starter flow');
  },
}));

describe('StarterScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSetupComplete = true;
    mockCanDismiss.mockReturnValue(true);
    mockStarterProps = {};
  });

  it('redirects Home when setup has already been completed', async () => {
    await render(<StarterScreen />);

    expect(mockReplace).toHaveBeenCalledWith('/');
    expect(mockStarterProps.onDone).toBeUndefined();
  });

  it('dismisses back to an existing Home when setup completes', async () => {
    mockSetupComplete = true;
    const screen = await render(<StarterScreen />);
    expect(screen.queryByText('Starter flow')).toBeNull();

    mockReplace.mockClear();
    mockSetupComplete = false;
    await screen.rerender(<StarterScreen />);
    expect(screen.getByText('Starter flow')).toBeTruthy();

    await act(() => {
      mockStarterProps.onDone?.();
    });
    expect(mockDismissTo).toHaveBeenCalledWith('/');
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('replaces with Home when there is no navigation stack to dismiss', async () => {
    mockSetupComplete = false;
    mockCanDismiss.mockReturnValue(false);
    await render(<StarterScreen />);

    await act(() => {
      mockStarterProps.onDone?.();
    });
    expect(mockReplace).toHaveBeenCalledWith('/');
    expect(mockDismissTo).not.toHaveBeenCalled();
  });
});
