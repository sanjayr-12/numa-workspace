import { fireEvent, render } from '@testing-library/react-native';

import { ReleaseNotesModal } from '@/components/release-notes-modal';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    backgroundElement: '#212225',
    scrim: 'rgba(0,0,0,0.6)',
    text: '#ffffff',
    textSecondary: '#b0b4ba',
  }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

describe('ReleaseNotesModal', () => {
  it('shows the version, date, and grouped release note items, and closes', async () => {
    const onClose = jest.fn();
    const screen = await render(
      <ReleaseNotesModal
        note={{
          version: '1.2.3',
          date: '2030-01-02',
          sections: [
            { title: 'Added', items: ['Add a feature.'] },
            { title: 'Fixed', items: ['Fix a bug.', 'Keep another fix.'] },
          ],
        }}
        onClose={onClose}
      />
    );

    expect(screen.getByText('CHANGELOG')).toBeTruthy();
    expect(screen.getByText('Version 1.2.3 · 2030-01-02')).toBeTruthy();
    expect(screen.getByText('Added')).toBeTruthy();
    expect(screen.getByText('Add a feature.')).toBeTruthy();
    expect(screen.getByText('Fixed')).toBeTruthy();
    expect(screen.getByText('Fix a bug.')).toBeTruthy();
    expect(screen.getByText('Keep another fix.')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Close changelog'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
