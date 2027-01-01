import { fireEvent, render } from '@testing-library/react-native';

import { PreviewOptions } from '@/features/preview/components/preview-options';

let mockDemoMode = true;
const mockClearDemoLayout = jest.fn();
const mockResetDemoLayout = jest.fn();
const mockGoHome = jest.fn();
const mockPreviewFirstRun = jest.fn();

jest.mock('@/features/preview/environment', () => ({
  get isDemoMode() {
    return mockDemoMode;
  },
}));

jest.mock('@/features/workspaces/workspace-provider', () => ({
  useWorkspaceActions: () => ({
    clearDemoLayout: mockClearDemoLayout,
    resetDemoLayout: mockResetDemoLayout,
  }),
}));

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    text: '#000000',
    textSecondary: '#60646c',
    textTertiary: '#656b73',
    backgroundElement: '#f0f0f3',
    border: '#e8e8ec',
  }),
}));

describe('PreviewOptions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDemoMode = true;
  });

  it('renders only in Expo demo mode', async () => {
    const active = await render(
      <PreviewOptions onGoHome={mockGoHome} onPreviewFirstRun={mockPreviewFirstRun} />
    );
    expect(active.getByText('EXPO GO PREVIEW')).toBeTruthy();

    mockDemoMode = false;
    await active.rerender(
      <PreviewOptions onGoHome={mockGoHome} onPreviewFirstRun={mockPreviewFirstRun} />
    );
    expect(active.queryByText('EXPO GO PREVIEW')).toBeNull();
    expect(active.toJSON()).toBeNull();
  });

  it('clears, resets, and replays first-run setup through the shared actions', async () => {
    const screen = await render(
      <PreviewOptions onGoHome={mockGoHome} onPreviewFirstRun={mockPreviewFirstRun} />
    );

    await fireEvent.press(screen.getByLabelText('Clear Home and workspaces'));
    expect(mockClearDemoLayout).toHaveBeenCalledTimes(1);
    expect(mockGoHome).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByLabelText('Reset demo data'));
    expect(mockResetDemoLayout).toHaveBeenCalledTimes(1);
    expect(mockGoHome).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByLabelText('Preview first-run setup'));
    expect(mockPreviewFirstRun).toHaveBeenCalledTimes(1);
  });
});
