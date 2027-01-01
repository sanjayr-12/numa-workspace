import { act, renderHook } from '@testing-library/react-native';
import * as Updates from 'expo-updates';
import { AppState, type AppStateStatus } from 'react-native';

import { fetchLatestRelease, type LatestRelease } from '@/features/updates/github-release';
import { isDevBuild } from '@/features/updates/app-version';
import { resetReleaseCheckStateForTests, useAppUpdate } from '@/features/updates/use-app-update';

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.0.0',
}));

jest.mock('expo-linking', () => ({
  openURL: jest.fn(async () => true),
}));

jest.mock('@/features/preview/environment', () => ({
  isDemoMode: false,
}));

jest.mock('@/features/updates/app-version', () => ({
  isDevBuild: jest.fn(() => false),
}));

jest.mock('expo-updates', () => ({
  isEnabled: true,
  checkAutomatically: 'ON_LOAD',
  UpdatesCheckAutomaticallyValue: { ON_LOAD: 'ON_LOAD', NEVER: 'NEVER' },
  checkForUpdateAsync: jest.fn(async () => ({ isAvailable: false })),
  fetchUpdateAsync: jest.fn(async () => ({})),
  reloadAsync: jest.fn(async () => {}),
  useUpdates: jest.fn(() => ({
    availableUpdate: undefined,
    isDownloading: false,
    isRestarting: false,
    isUpdateAvailable: false,
    isUpdatePending: false,
    downloadProgress: null,
  })),
}));

jest.mock('@/features/updates/github-release', () => ({
  ...jest.requireActual('@/features/updates/github-release'),
  fetchLatestRelease: jest.fn(),
}));

const fetchMock = jest.mocked(fetchLatestRelease);
const checkForUpdateMock = jest.mocked(Updates.checkForUpdateAsync);
const isDevBuildMock = jest.mocked(isDevBuild);

const release: LatestRelease = {
  version: '1.1.0',
  apkUrl: 'https://example.test/app.apk',
  releaseUrl: 'https://example.test/releases/v1.1.0',
};

let appStateListener: ((state: AppStateStatus) => void) | null = null;

function setAppStateValue(state: AppStateStatus) {
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: state });
}

async function setAppState(state: AppStateStatus) {
  setAppStateValue(state);
  await act(() => {
    appStateListener?.(state);
  });
}

describe('useAppUpdate', () => {
  beforeEach(() => {
    resetReleaseCheckStateForTests();
    jest.useFakeTimers({ now: new Date(2030, 0, 1, 12, 0, 0) });
    jest.clearAllMocks();
    setAppStateValue('active');
    appStateListener = null;
    fetchMock.mockReset();
    isDevBuildMock.mockReturnValue(false);
    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, handler) => {
      if (type === 'change') {
        appStateListener = handler as (state: AppStateStatus) => void;
      }
      return { remove: jest.fn() } as ReturnType<typeof AppState.addEventListener>;
    });
  });

  afterEach(() => {
    resetReleaseCheckStateForTests();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('skips production APK release checks on dev builds', async () => {
    isDevBuildMock.mockReturnValue(true);
    fetchMock.mockResolvedValue(release);

    const { result, unmount } = await renderHook(() => useAppUpdate());

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.update).toBeNull();
    await unmount();
  });

  it('keeps the hourly foreground cadence after a successful check', async () => {
    fetchMock.mockResolvedValue(release);
    const { result, unmount } = await renderHook(() => useAppUpdate());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(checkForUpdateMock).not.toHaveBeenCalled();
    expect(result.current.update).toEqual({
      kind: 'apk',
      version: '1.1.0',
      url: 'https://example.test/app.apk',
    });

    await act(async () => {
      await jest.advanceTimersByTimeAsync(30 * 60 * 1000);
    });
    await setAppState('background');
    await setAppState('active');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockResolvedValue({ ...release, version: '1.2.0' });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30 * 60 * 1000);
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(checkForUpdateMock).toHaveBeenCalledTimes(1);
    expect(result.current.update?.version).toBe('1.2.0');
    await unmount();
  });

  it('retries failed checks on foreground backoff instead of caching for an hour', async () => {
    fetchMock.mockResolvedValue(null);
    const { unmount } = await renderHook(() => useAppUpdate());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(30 * 1000);
    });
    await setAppState('background');
    await setAppState('active');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(30 * 1000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(119 * 1000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(checkForUpdateMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(release);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(240 * 1000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(checkForUpdateMock).not.toHaveBeenCalled();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(checkForUpdateMock).toHaveBeenCalledTimes(1);
    await unmount();
  });

  it('aborts a hung request after the timeout and starts the failure backoff', async () => {
    const signals: AbortSignal[] = [];
    fetchMock.mockImplementation((signal) => {
      if (!signal) {
        return Promise.resolve(null);
      }
      signals.push(signal);
      return new Promise((resolve) => {
        signal.addEventListener('abort', () => resolve(null), { once: true });
      });
    });

    const { unmount } = await renderHook(() => useAppUpdate());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(signals[0]?.aborted).toBe(false);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(14_999);
    });
    expect(signals[0]?.aborted).toBe(false);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });
    expect(signals[0]?.aborted).toBe(true);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(60 * 1000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(signals[1]?.aborted).toBe(false);
    await unmount();
  });

  it('aborts an in-flight fetch on unmount without starting a failure cooldown', async () => {
    let firstSignal: AbortSignal | undefined;
    fetchMock.mockImplementationOnce((signal) => {
      firstSignal = signal;
      return new Promise((resolve) => {
        signal?.addEventListener('abort', () => resolve(null), { once: true });
      });
    });

    const first = await renderHook(() => useAppUpdate());
    expect(firstSignal?.aborted).toBe(false);
    await first.unmount();
    expect(firstSignal?.aborted).toBe(true);

    fetchMock.mockResolvedValueOnce(release);
    const second = await renderHook(() => useAppUpdate());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await second.unmount();
  });
});
