import { act, render } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import { HomeArrangeView } from '@/components/home-arrange-view';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    border: '#26282c',
    textSecondary: '#b0b4ba',
    textTertiary: '#8c9199',
  }),
}));

const mockWorkspaceGridProps = {
  current: null as ComponentProps<
    typeof import('@/components/arrange-workspace-grid').ArrangeWorkspaceGrid
  > | null,
};
const mockAppListProps = {
  current: null as ComponentProps<
    typeof import('@/components/arrange-app-list').ArrangeAppList
  > | null,
};

jest.mock('@/components/arrange-workspace-grid', () => {
  const React = jest.requireActual('react');
  return {
    ArrangeWorkspaceGrid: (props: Record<string, unknown>) => {
      mockWorkspaceGridProps.current = props as never;
      return React.createElement('View', { testID: 'mock-workspace-grid' });
    },
  };
});

jest.mock('@/components/arrange-app-list', () => {
  const React = jest.requireActual('react');
  return {
    ArrangeAppList: (props: Record<string, unknown>) => {
      mockAppListProps.current = props as never;
      return React.createElement('View', { testID: 'mock-app-list' });
    },
  };
});

const shake = { value: 0 } as unknown as SharedValue<number>;

function renderView(overrides: Partial<ComponentProps<typeof HomeArrangeView>> = {}) {
  return render(
    <HomeArrangeView
      workspaces={[]}
      workspaceSize={null}
      apps={[]}
      showIcons={false}
      onReorderWorkspaces={jest.fn()}
      onReorderApps={jest.fn()}
      onWorkspaceDragActiveChange={jest.fn()}
      onAppDragActiveChange={jest.fn()}
      shake={shake}
      {...overrides}
    />
  );
}

describe('HomeArrangeView', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('scrolls the arrange sections and disables scrolling while dragging', async () => {
    const onWorkspaceDragActiveChange = jest.fn();
    const onAppDragActiveChange = jest.fn();
    const screen = await renderView({ onWorkspaceDragActiveChange, onAppDragActiveChange });

    expect(screen.getByTestId('mock-workspace-grid')).toBeTruthy();
    expect(screen.getByTestId('mock-app-list')).toBeTruthy();
    expect(screen.getByTestId('home-arrange-scroll').props.scrollEnabled).toBe(true);
    expect(screen.getByTestId('home-arrange-scroll').props.showsVerticalScrollIndicator).toBe(
      false
    );
    expect(screen.queryByLabelText('Scroll bar')).toBeNull();

    await act(() => mockWorkspaceGridProps.current?.onDragActiveChange(true));
    expect(onWorkspaceDragActiveChange).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('home-arrange-scroll').props.scrollEnabled).toBe(false);

    await act(() => mockWorkspaceGridProps.current?.onDragActiveChange(false));
    expect(onWorkspaceDragActiveChange).toHaveBeenCalledWith(false);
    expect(screen.getByTestId('home-arrange-scroll').props.scrollEnabled).toBe(true);

    await act(() => mockAppListProps.current?.onDragActiveChange(true));
    expect(onAppDragActiveChange).toHaveBeenCalledWith(true);
    expect(screen.getByTestId('home-arrange-scroll').props.scrollEnabled).toBe(false);

    await act(() => mockAppListProps.current?.onDragActiveChange(false));
    expect(onAppDragActiveChange).toHaveBeenCalledWith(false);
    expect(screen.getByTestId('home-arrange-scroll').props.scrollEnabled).toBe(true);
  });

  it('renders the workspace grid even before a size has been measured', async () => {
    await renderView({ workspaceSize: null });
    expect(mockWorkspaceGridProps.current?.size).toBeNull();
  });
});
