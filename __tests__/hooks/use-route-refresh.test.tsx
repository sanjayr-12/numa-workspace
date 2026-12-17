import { act, renderHook } from '@testing-library/react-native';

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
});
