import { fireEvent, render } from '@testing-library/react-native';

import { HomeEmptySetup } from '@/features/workspaces/components/home-empty-setup';

jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));

describe('HomeEmptySetup', () => {
  it('offers Add apps, New workspace, and Import layout tiles', async () => {
    const onAddApps = jest.fn();
    const onNewWorkspace = jest.fn();
    const onImportLayout = jest.fn();
    const screen = await render(
      <HomeEmptySetup
        onAddApps={onAddApps}
        onNewWorkspace={onNewWorkspace}
        onImportLayout={onImportLayout}
      />
    );

    expect(screen.getByText('Add apps')).toBeTruthy();
    expect(screen.getByText('New workspace')).toBeTruthy();
    expect(screen.getByText('Import layout')).toBeTruthy();
    expect(screen.getByText('Use a shared file')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Import layout'));
    expect(onImportLayout).toHaveBeenCalledTimes(1);
    expect(onAddApps).not.toHaveBeenCalled();
    expect(onNewWorkspace).not.toHaveBeenCalled();
  });
});
