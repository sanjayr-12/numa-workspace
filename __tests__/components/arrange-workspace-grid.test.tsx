import { Dimensions } from 'react-native';
import { render } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import { ArrangeWorkspaceGrid } from '@/components/arrange-workspace-grid';
import { Grid, MaxContentWidth, Spacing } from '@/constants/theme';

jest.mock('react-native-gesture-handler', () => {
  const pan = {} as Record<string, jest.Mock>;
  for (const method of ['enabled', 'minDistance', 'onStart', 'onUpdate', 'onEnd', 'onFinalize']) {
    pan[method] = jest.fn(() => pan);
  }
  return {
    Gesture: { Pan: () => pan },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  };
});

jest.mock('react-native-reanimated', () => ({
  cancelAnimation: jest.fn(),
  withTiming: (value: number) => value,
}));

jest.mock('react-native-worklets', () => ({
  scheduleOnRN: jest.fn(),
}));

jest.mock('@/hooks/use-reorder-state', () => ({
  useReorderState: () => ({
    order: { value: [] },
    activeId: { value: null },
    startX: { value: 0 },
    startY: { value: 0 },
    dragX: { value: 0 },
    dragY: { value: 0 },
    targetIndex: { value: 0 },
    settling: { value: false },
    dragToken: { value: 0 },
    initialOrder: { value: [] },
    commit: jest.fn(),
    setActive: jest.fn(),
  }),
}));

const mockTileProps = {
  current: null as ComponentProps<
    typeof import('@/components/arrange-workspace-tile').ArrangeWorkspaceTile
  > | null,
};

jest.mock('@/components/arrange-workspace-tile', () => ({
  ArrangeWorkspaceTile: (props: Record<string, unknown>) => {
    mockTileProps.current = props as never;
    return null;
  },
}));

const workspaces = [
  { id: 'social', name: 'Social', icon: 'message', appCount: 5 },
  { id: 'work', name: 'Work', icon: 'briefcase', appCount: 5 },
] as const;

const shake = { value: 0 } as unknown as SharedValue<number>;

describe('ArrangeWorkspaceGrid', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTileProps.current = null;
  });

  it('derives fallback dimensions before the workspace grid has measured', async () => {
    const screen = await render(
      <ArrangeWorkspaceGrid
        workspaces={[...workspaces]}
        size={null}
        onReorder={jest.fn()}
        onDragActiveChange={jest.fn()}
        shake={shake}
      />
    );

    const windowWidth = Dimensions.get('window').width;
    const fallbackWidth = Math.min(windowWidth, MaxContentWidth) - Spacing.four * 2;

    expect(screen.toJSON()).not.toBeNull();
    expect(mockTileProps.current).toMatchObject({
      columns: 2,
      tileWidth: (fallbackWidth - Spacing.two) / 2,
      tileHeight: Grid.folderTileMinHeight,
    });
  });

  it('uses the reported size when available', async () => {
    await render(
      <ArrangeWorkspaceGrid
        workspaces={[...workspaces]}
        size={{ width: 352, height: 106 }}
        onReorder={jest.fn()}
        onDragActiveChange={jest.fn()}
        shake={shake}
      />
    );

    expect(mockTileProps.current).toMatchObject({
      tileWidth: (352 - Spacing.two) / 2,
      tileHeight: 106,
    });
  });
});
