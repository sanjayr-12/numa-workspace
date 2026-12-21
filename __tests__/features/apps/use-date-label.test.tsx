import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { addListener } from '@/features/apps/launcher';
import { formatDateLabel, useDateLabel } from '@/features/apps/use-date-label';

jest.mock('@/features/apps/launcher', () => ({
  addListener: jest.fn(() => ({ remove: jest.fn() })),
}));

const addListenerMock = jest.mocked(addListener);

describe('useDateLabel', () => {
  let dateListener: (() => void) | null = null;
  let appStateListener: ((state: AppStateStatus) => void) | null = null;
  const removeDateListener = jest.fn();
  const removeAppStateListener = jest.fn();

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2030, 0, 15, 23, 59) });
    dateListener = null;
    appStateListener = null;
    removeDateListener.mockClear();
    removeAppStateListener.mockClear();
    addListenerMock.mockImplementation((eventName, listener) => {
      if (eventName === 'onDateChanged') {
        dateListener = listener as () => void;
      }
      return { remove: removeDateListener };
    });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
      if (type === 'change') {
        appStateListener = handler as (state: AppStateStatus) => void;
      }
      return { remove: removeAppStateListener } as ReturnType<typeof AppState.addEventListener>;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('formats a localized weekday, day and month', () => {
    const date = new Date(2030, 0, 15, 9, 30);

    expect(formatDateLabel(date)).toBe(
      new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(date)
    );
  });

  it('refreshes on native date broadcasts and foreground returns', async () => {
    const { result, unmount } = await renderHook(() => useDateLabel());
    expect(result.current.label).toBe(formatDateLabel(new Date(2030, 0, 15, 23, 59)));

    jest.setSystemTime(new Date(2030, 0, 16, 0, 1));
    await act(() => {
      dateListener?.();
    });
    expect(result.current.label).toBe(formatDateLabel(new Date(2030, 0, 16, 0, 1)));

    jest.setSystemTime(new Date(2030, 0, 17, 8, 0));
    await act(() => {
      appStateListener?.('active');
    });
    expect(result.current.label).toBe(formatDateLabel(new Date(2030, 0, 17, 8, 0)));

    await unmount();
    expect(removeDateListener).toHaveBeenCalled();
    expect(removeAppStateListener).toHaveBeenCalled();
  });
});
