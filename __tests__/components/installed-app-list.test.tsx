import { fireEvent, render } from '@testing-library/react-native';

import { InstalledAppList } from '@/components/installed-app-list';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    text: '#000000',
    textSecondary: '#60646c',
    textTertiary: '#656b73',
    backgroundElement: '#f0f0f3',
    border: '#e8e8ec',
    accent: '#1b68d4',
    onAccent: '#ffffff',
  }),
}));

const apps = [
  {
    packageName: 'com.example.chat',
    label: 'Chat',
    isSystem: false,
  },
  {
    packageName: 'com.example.clock',
    label: 'Clock',
    isSystem: true,
  },
];

describe('InstalledAppList', () => {
  it('toggles apps, hides preinstalled apps by default, and filters by search', async () => {
    const onToggle = jest.fn();
    const screen = await render(
      <InstalledAppList
        apps={apps}
        selected={new Set(['com.example.other'])}
        onToggle={onToggle}
        safeBottomInset={0}
      />
    );

    expect(screen.getByText('Chat')).toBeTruthy();
    expect(screen.queryByText('Clock')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Chat'));
    expect(onToggle).toHaveBeenCalledWith('com.example.chat');

    await fireEvent.press(screen.getByLabelText('Show preinstalled system apps'));
    expect(screen.getByText('Clock')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Search installed apps'), 'chat');
    expect(screen.getByText('Chat')).toBeTruthy();
    expect(screen.queryByText('Clock')).toBeNull();

    await fireEvent.changeText(screen.getByLabelText('Search installed apps'), 'missing');
    expect(screen.getByText('No matching apps.')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Clear search'));
    expect(screen.getByText('Clock')).toBeTruthy();
  });

  it('shows selected state and the empty-list fallback', async () => {
    const selected = await render(
      <InstalledAppList
        apps={apps}
        selected={new Set(['com.example.chat'])}
        onToggle={jest.fn()}
        safeBottomInset={0}
      />
    );
    expect(selected.getByLabelText('Chat').props.accessibilityState).toEqual({ checked: true });

    const empty = await render(
      <InstalledAppList apps={[]} selected={new Set()} onToggle={jest.fn()} safeBottomInset={0} />
    );
    expect(empty.getByText('No matching apps.')).toBeTruthy();
  });
});
