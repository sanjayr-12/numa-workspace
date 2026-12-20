import { act, renderHook } from '@testing-library/react-native';

import { useAppActions } from '@/features/apps/use-app-actions';

jest.mock('@/features/apps/launcher', () => ({
  getAppShortcuts: jest.fn(async () => []),
  launchAppOrShortcut: jest.fn(async () => true),
  openAppInfo: jest.fn(async () => {}),
  startAppShortcut: jest.fn(async () => true),
}));

function renderActions() {
  return renderHook(() => useAppActions(new Map()));
}

describe('useAppActions', () => {
  it('keeps the shortcut item key as the action target id', async () => {
    const { result, unmount } = await renderActions();

    await act(() => {
      result.current.openActions({
        itemId: 'shortcut:com.example.app:com.example.app.Open',
        packageName: 'com.example.app',
        shortcutId: 'com.example.app.Open',
        label: 'Example shortcut',
      });
    });

    expect(result.current.target).toMatchObject({
      itemId: 'shortcut:com.example.app:com.example.app.Open',
      packageName: 'com.example.app',
      shortcutId: 'com.example.app.Open',
      label: 'Example shortcut',
    });
    unmount();
  });

  it('falls back to the package name for plain app items', async () => {
    const { result, unmount } = await renderActions();

    await act(() => {
      result.current.openActions({
        itemId: 'com.example.app',
        packageName: 'com.example.app',
        label: 'Example app',
      });
    });

    expect(result.current.target).toMatchObject({
      itemId: 'com.example.app',
      packageName: 'com.example.app',
    });
    unmount();
  });
});
