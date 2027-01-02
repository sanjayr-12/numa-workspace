import { render } from '@testing-library/react-native';

import { WorkspaceIcon } from '@/components/workspace-icon';
import { Colors } from '@/constants/theme';
import { PaletteContext, WorkspaceIconStyleContext } from '@/hooks/use-theme';

jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));

describe('WorkspaceIcon', () => {
  it('uses the production-style primary text color by default', async () => {
    const screen = await render(<WorkspaceIcon icon="folder" size={22} />);

    expect(screen.getByTestId('workspace-icon').props.tintColor).toBe(Colors.dark.text);
  });

  it('uses the current palette accent only when the user opts in', async () => {
    const screen = await render(
      <PaletteContext.Provider value="midnight">
        <WorkspaceIconStyleContext.Provider value="accent">
          <WorkspaceIcon icon="folder" size={22} />
        </WorkspaceIconStyleContext.Provider>
      </PaletteContext.Provider>
    );

    expect(screen.getByTestId('workspace-icon').props.tintColor).toBe(Colors.midnight.accent);
  });
});
