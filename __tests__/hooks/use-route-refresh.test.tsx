import { act, renderHook } from '@testing-library/react-native';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import { useRouteRefresh } from '@/hooks/use-route-refresh';

type RenderProps = {
  routeKey: string | undefined;
  onRefresh: () => void;
};

describe('useRouteRefresh', () => {
  let nextFrameId: number;
  let frames: Map<number, FrameRequestCallback>;
  let requestFrame: jest.SpiedFunction<typeof requestAnimationFrame>;
  let cancelFrame: jest.SpiedFunction<typeof cancelAnimationFrame>;

  beforeEach(() => {
    nextFrameId = 1;
    frames = new Map();
    requestFrame = jest
      .spyOn(globalThis, 'requestAnimationFrame')
      .mockImplementation((callback) => {
        const id = nextFrameId++;
        frames.set(id, callback);
        return id;
      });
    cancelFrame = jest.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id) => {
      if (typeof id === 'number') {
        frames.delete(id);
      }
    });
  });

  afterEach(() => {
    requestFrame.mockRestore();
    cancelFrame.mockRestore();
  });

  const flushNextFrame = async () => {
    const next = frames.entries().next();
    if (next.done) {
      throw new Error('No queued animation frame');
    }
    const [id, callback] = next.value;
    frames.delete(id);
    await act(() => {
      callback(16);
    });
  };

  it('refreshes twice across two frames for a route', async () => {
    const onRefresh = jest.fn();

    await renderHook(
      ({ routeKey, onRefresh: refresh }: RenderProps) => useRouteRefresh(routeKey, refresh),
      { initialProps: { routeKey: '/', onRefresh } }
    );

    expect(onRefresh).not.toHaveBeenCalled();
    expect(frames.size).toBe(1);

    await flushNextFrame();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(frames.size).toBe(1);

    await flushNextFrame();
    expect(onRefresh).toHaveBeenCalledTimes(2);
    expect(frames.size).toBe(0);
  });

  it('schedules a fresh refresh pair when the route changes', async () => {
    const onRefresh = jest.fn();
    const { rerender } = await renderHook(
      ({ routeKey, onRefresh: refresh }: RenderProps) => useRouteRefresh(routeKey, refresh),
      { initialProps: { routeKey: '/', onRefresh } }
    );

    await flushNextFrame();
    await flushNextFrame();
    expect(onRefresh).toHaveBeenCalledTimes(2);

    await rerender({ routeKey: '/workspace/folder', onRefresh });
    expect(frames.size).toBe(1);

    await flushNextFrame();
    await flushNextFrame();
    expect(onRefresh).toHaveBeenCalledTimes(4);
  });

  it('cancels the pending refresh frames on unmount and route change', async () => {
    const onRefresh = jest.fn();
    const { rerender, unmount } = await renderHook(
      ({ routeKey, onRefresh: refresh }: RenderProps) => useRouteRefresh(routeKey, refresh),
      { initialProps: { routeKey: '/', onRefresh } }
    );

    expect(frames.size).toBe(1);
    const firstId = frames.keys().next().value;
    expect(firstId).toBeDefined();

    await rerender({ routeKey: '/workspace/folder', onRefresh });
    expect(cancelFrame).toHaveBeenCalledWith(firstId);
    expect(frames.size).toBe(1);

    const secondId = frames.keys().next().value;
    expect(secondId).toBeDefined();

    await unmount();
    expect(cancelFrame).toHaveBeenCalledWith(secondId);
    expect(frames.size).toBe(0);
    expect(requestFrame).toHaveBeenCalledTimes(2);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it('does nothing when the route key is undefined', async () => {
    const onRefresh = jest.fn();

    await renderHook(
      ({ routeKey, onRefresh: refresh }: RenderProps) => useRouteRefresh(routeKey, refresh),
      { initialProps: { routeKey: undefined, onRefresh } }
    );

    expect(requestFrame).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
    expect(onRefresh).not.toHaveBeenCalled();
  });

  describe('Android window recovery', () => {
    let change: (state: AppStateStatus) => void;
    let focus: () => void;
    let blur: () => void;
    const remove = jest.fn();

    beforeEach(() => {
      jest.replaceProperty(Platform, 'OS', 'android');
      Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
      remove.mockClear();
      jest.spyOn(AppState, 'addEventListener').mockImplementation((event, listener) => {
        if (event === 'change') change = listener as typeof change;
        if (event === 'focus') focus = listener as typeof focus;
        if (event === 'blur') blur = listener as typeof blur;
        return { remove };
      });
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it.each(['focus first', 'resume first', 'resume only', 'focus only'])(
      'refreshes the same route on return (%s) and once on the first later touch',
      async (order) => {
        const refresh = jest.fn();
        const { result } = await renderHook(() => useRouteRefresh('/', refresh));
        blur();
        if (order !== 'focus only') change('background');
        expect(frames.size).toBe(0);
        if (order === 'focus first') {
          focus();
          expect(frames.size).toBe(0);
        }
        if (order !== 'focus only') change('active');
        if (order === 'resume first' || order === 'focus only') focus();
        expect(frames.size).toBe(1);
        await flushNextFrame();
        await flushNextFrame();
        expect(refresh).toHaveBeenCalledTimes(2);
        expect(frames.size).toBe(0);
        result.current();
        result.current();
        expect(refresh).toHaveBeenCalledTimes(3);
        expect(frames.size).toBe(0);
      }
    );

    it('keeps one touch redraw when Home dismisses a folder during resume', async () => {
      const refresh = jest.fn();
      const { result, rerender } = await renderHook(
        (route: string) => useRouteRefresh(route, refresh),
        { initialProps: '/workspace/folder' }
      );
      change('background');
      change('active');
      await rerender('/');
      expect(frames.size).toBe(1);
      await flushNextFrame();
      await flushNextFrame();
      result.current();
      result.current();
      expect(refresh).toHaveBeenCalledTimes(3);
    });

    it('ignores a cancelled frame delivered after focus returns', async () => {
      const refresh = jest.fn();
      await renderHook(() => useRouteRefresh('/', refresh));
      const stale = [...frames.values()][0];
      blur();
      focus();
      stale(16);
      expect(refresh).not.toHaveBeenCalled();
      expect(frames.size).toBe(1);
      await flushNextFrame();
      await flushNextFrame();
      expect(refresh).toHaveBeenCalledTimes(2);
      expect(frames.size).toBe(0);
    });

    it('does not restart rendering on a route change behind a blurred window', async () => {
      const refresh = jest.fn();
      const { rerender } = await renderHook((route: string) => useRouteRefresh(route, refresh), {
        initialProps: '/options',
      });
      blur();
      await rerender('/');
      expect(frames.size).toBe(0);
      focus();
      expect(frames.size).toBe(1);
    });

    it('bounds redraw work across rapid repeated returns and route replacements', async () => {
      const refresh = jest.fn();
      const { result, rerender, unmount } = await renderHook(
        (route: string) => useRouteRefresh(route, refresh),
        { initialProps: '/' }
      );
      for (let index = 0; index < 50; index++) {
        blur();
        change('background');
        if (index % 2 === 0) focus();
        change('active');
        focus();
        await rerender(index % 2 === 0 ? '/workspace/folder' : '/');
        expect(frames.size).toBe(1);
      }
      await flushNextFrame();
      await flushNextFrame();
      result.current();
      result.current();
      expect(refresh).toHaveBeenCalledTimes(3);
      expect(frames.size).toBe(0);
      await unmount();
      expect(remove).toHaveBeenCalledTimes(3);
    });

    it('queues an immediate one-shot touch refresh without cancelling the frame pair', async () => {
      const refresh = jest.fn();
      const { result } = await renderHook(() => useRouteRefresh('/', refresh));
      blur();
      focus();
      expect(frames.size).toBe(1);

      result.current();
      result.current();

      expect(refresh).toHaveBeenCalledTimes(1);
      expect(frames.size).toBe(1);
      await flushNextFrame();
      await flushNextFrame();
      expect(refresh).toHaveBeenCalledTimes(3);
      expect(frames.size).toBe(0);
    });

    it('coalesces overlapping events and cancels on blur, background and teardown', async () => {
      const refresh = jest.fn();
      const { result, unmount } = await renderHook(() => useRouteRefresh('/', refresh));
      focus();
      focus();
      result.current();
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(frames.size).toBe(1);
      await flushNextFrame();
      blur();
      result.current();
      expect(frames.size).toBe(0);
      focus();
      change('background');
      result.current();
      expect(frames.size).toBe(0);
      change('active');
      await flushNextFrame();
      await unmount();
      expect(remove).toHaveBeenCalledTimes(3);
      expect(frames.size).toBe(0);
      expect(refresh).toHaveBeenCalledTimes(3);
    });

    it('defers a background mount and extends the pair if focus returns between frames', async () => {
      Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'background' });
      const refresh = jest.fn();
      await renderHook(() => useRouteRefresh('/', refresh));
      expect(frames.size).toBe(0);
      change('active');
      await flushNextFrame();
      focus();
      await flushNextFrame();
      await flushNextFrame();
      expect(refresh).toHaveBeenCalledTimes(3);
      expect(frames.size).toBe(0);
    });
  });
});
