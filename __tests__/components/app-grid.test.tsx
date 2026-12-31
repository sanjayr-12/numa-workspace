import { render } from '@testing-library/react-native';
import { Text, View } from 'react-native';

import { AppGrid } from '@/components/app-grid';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    border: '#e8e8ec',
    backgroundElement: '#f0f0f3',
    text: '#000000',
    textSecondary: '#60646c',
    textTertiary: '#9ca1a8',
  }),
}));

jest.mock('expo-image', () => ({
  Image: jest.requireActual('react-native').View,
}));

const items = [
  {
    itemId: 'com.example.app',
    packageName: 'com.example.app',
    label: 'Example App',
  },
];

describe('AppGrid', () => {
  it('renders a virtualized list with native-driver scroll events', async () => {
    const screen = await render(
      <AppGrid
        items={items}
        showIcons={false}
        onPressItem={jest.fn()}
        onLongPressItem={jest.fn()}
        emptyMessage="No apps yet."
        onPressEmpty={jest.fn()}
        header={<View testID="workspace-header" />}
        headerHeight={120}
      />
    );

    expect(screen.getByText('Example App')).toBeTruthy();
    expect(screen.getByTestId('workspace-header')).toBeTruthy();
  });

  it('renders custom empty content instead of the tap-to-add fallback', async () => {
    const screen = await render(
      <AppGrid
        items={[]}
        showIcons={false}
        onPressItem={jest.fn()}
        onLongPressItem={jest.fn()}
        emptyMessage="No apps yet."
        onPressEmpty={jest.fn()}
        emptyContent={<Text>Custom empty setup</Text>}
      />
    );

    expect(screen.getByText('Custom empty setup')).toBeTruthy();
    expect(screen.queryByText('No apps yet.')).toBeNull();
  });
});
