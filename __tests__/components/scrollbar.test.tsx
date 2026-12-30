import { act, render } from '@testing-library/react-native';
import { Profiler } from 'react';
import { Animated, PanResponder, StyleSheet, type GestureResponderEvent } from 'react-native';

import { Scrollbar } from '@/components/scrollbar';
import { ScrollbarMetrics } from '@/constants/theme';

import { gestureState, panResponderConfig } from '../helpers/pan-responder';

jest.mock('@/hooks/use-theme', () => ({
  useTheme: () => ({
    border: '#e8e8ec',
    textSecondary: '#60646c',
    textTertiary: '#656b73',
  }),
}));

async function renderScrollbar(viewportHeight = 400, contentHeight = 1200) {
  return render(
    <Scrollbar
      viewportHeight={viewportHeight}
      contentHeight={contentHeight}
      scrollY={new Animated.Value(0)}
      onScrollToOffset={jest.fn()}
    />
  );
}

describe('Scrollbar', () => {
  it('renders a 44dp right-aligned touch area with a 4dp track and no incomplete adjustable role', async () => {
    const screen = await renderScrollbar();
    const touchArea = screen.getByLabelText('Scroll bar');
    const touchStyle = StyleSheet.flatten(touchArea.props.style);

    expect(touchArea.props.accessibilityRole).toBeUndefined();
    expect(screen.queryByRole('adjustable')).toBeNull();
    expect(touchStyle).toMatchObject({
      width: ScrollbarMetrics.touchWidth,
      right: ScrollbarMetrics.insetRight,
      alignItems: 'flex-end',
    });
    expect(ScrollbarMetrics.touchWidth).toBe(44);
  });

  it('does not render when content does not overflow', async () => {
    const screen = await renderScrollbar(400, 400);

    expect(screen.queryByLabelText('Scroll bar')).toBeNull();
  });

  it('mounts an overflowing scrollbar without a second render commit', async () => {
    const onRender = jest.fn();
    const screen = await render(
      <Profiler id="scrollbar" onRender={onRender}>
        <Scrollbar
          viewportHeight={400}
          contentHeight={1200}
          scrollY={new Animated.Value(0)}
          onScrollToOffset={jest.fn()}
        />
      </Profiler>
    );

    expect(screen.getByLabelText('Scroll bar')).toBeTruthy();
    expect(onRender).toHaveBeenCalledTimes(1);
  });

  it('drags from the grabbed thumb position using the latest callback', async () => {
    const createSpy = jest.spyOn(PanResponder, 'create');
    try {
      const scrollY = new Animated.Value(0);
      const firstOffset = jest.fn();
      const secondOffset = jest.fn();
      const screen = await render(
        <Scrollbar
          viewportHeight={400}
          contentHeight={1200}
          scrollY={scrollY}
          onScrollToOffset={firstOffset}
        />
      );
      const config = panResponderConfig(createSpy);
      const grantEvent = {
        nativeEvent: { locationY: 100 },
      } as unknown as GestureResponderEvent;
      const moveEvent = {} as unknown as GestureResponderEvent;

      await act(() => {
        config.onPanResponderGrant?.(grantEvent, gestureState());
      });
      expect(firstOffset).toHaveBeenCalledWith(112.5);

      await screen.rerender(
        <Scrollbar
          viewportHeight={400}
          contentHeight={1200}
          scrollY={scrollY}
          onScrollToOffset={secondOffset}
        />
      );
      expect(createSpy).toHaveBeenCalledTimes(1);

      config.onPanResponderMove?.(moveEvent, gestureState({ dy: 20 }));

      expect(secondOffset).toHaveBeenCalledWith(175);
      expect(firstOffset).toHaveBeenCalledTimes(1);
    } finally {
      createSpy.mockRestore();
    }
  });
});
