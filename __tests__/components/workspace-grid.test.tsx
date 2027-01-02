import { StyleSheet } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

import { WorkspaceGrid, type WorkspaceTileItem } from '@/components/workspace-grid';

jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));

const workspaces: WorkspaceTileItem[] = [
  { id: 'work', name: 'Work', icon: 'briefcase', appCount: 2 },
  { id: 'social', name: 'Social', icon: 'message', appCount: 3 },
];

describe('WorkspaceGrid', () => {
  it('keeps production intrinsic row sizing instead of forcing tile width as height', async () => {
    const onSizeChange = jest.fn();
    const screen = await render(
      <WorkspaceGrid
        workspaces={workspaces}
        onPressWorkspace={jest.fn()}
        onLongPressWorkspace={jest.fn()}
        onSizeChange={onSizeChange}
      />
    );

    await fireEvent(screen.getByTestId('workspace-grid'), 'layout', {
      nativeEvent: { layout: { width: 320, height: 104, x: 0, y: 0 } },
    });

    const row = screen.getAllByTestId('workspace-grid-row')[0];
    expect(StyleSheet.flatten(row.props.style).height).toBeUndefined();
    expect(onSizeChange).toHaveBeenCalledWith({ width: 320, height: 104 });
  });
});
