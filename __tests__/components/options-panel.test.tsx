import type { ComponentProps } from 'react';
import { fireEvent, render } from '@testing-library/react-native';

import { OptionsPanel } from '@/components/options-panel';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));

function renderPanel(overrides: Partial<ComponentProps<typeof OptionsPanel>> = {}) {
  return render(
    <OptionsPanel
      workspaces={[]}
      onAddApps={jest.fn()}
      onOpenSettings={jest.fn()}
      onCreateWorkspace={jest.fn()}
      onEditWorkspace={jest.fn()}
      onClose={jest.fn()}
      {...overrides}
    />
  );
}

describe('OptionsPanel layout section', () => {
  it('shows Export and Import layout rows and explains why export is unavailable', async () => {
    const onImportLayout = jest.fn();
    const onExportLayout = jest.fn();
    const screen = await renderPanel({
      onImportLayout,
      onExportLayout,
      canExportLayout: false,
    });

    expect(screen.getByText('LAYOUT')).toBeTruthy();
    expect(screen.getByText('Export layout')).toBeTruthy();
    expect(screen.getByText('Nothing to export yet')).toBeTruthy();
    await fireEvent.press(screen.getByText('Export layout'));
    expect(onExportLayout).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Import layout'));
    expect(onImportLayout).toHaveBeenCalledTimes(1);
  });

  it('exports when content exists and shows share errors inside the card', async () => {
    const onExportLayout = jest.fn();
    const screen = await renderPanel({
      canExportLayout: true,
      onExportLayout,
      onImportLayout: jest.fn(),
      layoutError: 'Unable to share the layout file.',
    });

    expect(screen.getByText('Save a file to share with someone else')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Export layout'));
    expect(onExportLayout).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Couldn't export layout")).toBeTruthy();
    expect(screen.getByText('Unable to share the layout file.')).toBeTruthy();
  });
});
