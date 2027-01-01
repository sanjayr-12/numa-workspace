import { StyleSheet } from 'react-native';
import { act, render } from '@testing-library/react-native';

import { AllAppsPanel } from '@/components/all-apps-panel';
import { InstalledAppList } from '@/components/installed-app-list';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    text: '#ffffff',
    textSecondary: '#b0b4ba',
    textTertiary: '#8c9199',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2e3135',
    border: '#26282c',
    accent: '#2d72d9',
    onAccent: '#ffffff',
  }),
}));

jest.mock('@/hooks/use-keyboard-height', () => ({
  useKeyboardHeight: () => 0,
}));

describe('search inputs', () => {
  it('lets the All apps search field shrink beside Clear', async () => {
    const screen = await render(<AllAppsPanel items={[]} onPressApp={jest.fn()} />);
    const input = screen.getByLabelText('Search all apps');
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
  });

  it('lets the installed-app search field shrink beside Clear', async () => {
    const screen = await render(
      <InstalledAppList apps={[]} selected={new Set()} onToggle={jest.fn()} safeBottomInset={0} />
    );
    const input = screen.getByLabelText('Search installed apps');
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
  });
});
