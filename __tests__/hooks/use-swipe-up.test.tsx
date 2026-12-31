import { render, renderHook } from '@testing-library/react-native';
import { Profiler } from 'react';
import { PanResponder, View, type GestureResponderEvent } from 'react-native';

import { useSwipeUp } from '@/hooks/use-swipe-up';

import { gestureState, panResponderConfig } from '../helpers/pan-responder';

function SwipeHarness({ onSwipeUp }: { onSwipeUp?: () => void }) {
  const handlers = useSwipeUp({ onSwipeUp });
  return <View testID="swipe-target" {...handlers} />;
}

describe('useSwipeUp', () => {
  it('attaches its pan handlers on the first render without a second mount commit', async () => {
    const onRender = jest.fn();
    const screen = await render(
      <Profiler id="swipe" onRender={onRender}>
        <SwipeHarness onSwipeUp={jest.fn()} />
      </Profiler>
    );

    expect(onRender).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('swipe-target').props.onMoveShouldSetResponder).toEqual(
      expect.any(Function)
    );
  });

  it('returns no pan handlers when there is no swipe action', async () => {
    const onRender = jest.fn();
    const screen = await render(
      <Profiler id="swipe" onRender={onRender}>
        <SwipeHarness />
      </Profiler>
    );

    expect(onRender).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('swipe-target').props.onMoveShouldSetResponder).toBeUndefined();
  });

  it('keeps one handler identity when its inputs change', async () => {
    const { result, rerender } = await renderHook(
      ({ onSwipeUp, enabled }: { onSwipeUp: () => void; enabled: boolean }) =>
        useSwipeUp({ onSwipeUp, enabled }),
      { initialProps: { onSwipeUp: () => {}, enabled: true } }
    );
    const handlers = result.current;

    await rerender({ onSwipeUp: () => {}, enabled: false });

    expect(result.current).toBe(handlers);
  });

  it('reads the latest swipe action and enabled flag without recreating the responder', async () => {
    const createSpy = jest.spyOn(PanResponder, 'create');
    try {
      const first = jest.fn();
      const second = jest.fn();
      const { result, rerender } = await renderHook(
        ({ onSwipeUp, enabled }: { onSwipeUp: () => void; enabled: boolean }) =>
          useSwipeUp({ onSwipeUp, enabled }),
        { initialProps: { onSwipeUp: first, enabled: true } }
      );
      const handlers = result.current;
      const config = panResponderConfig(createSpy);
      const event = {} as unknown as GestureResponderEvent;

      expect(config.onMoveShouldSetPanResponder?.(event, gestureState({ dy: -60 }))).toBe(true);

      await rerender({ onSwipeUp: second, enabled: true });

      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(result.current).toBe(handlers);

      config.onPanResponderGrant?.(event, gestureState());
      config.onPanResponderMove?.(event, gestureState({ dy: -60 }));

      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledTimes(1);

      await rerender({ onSwipeUp: second, enabled: false });

      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(config.onMoveShouldSetPanResponder?.(event, gestureState({ dy: -60 }))).toBe(false);
    } finally {
      createSpy.mockRestore();
    }
  });
});
