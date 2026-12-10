import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type PanResponderInstance,
} from 'react-native';

import { Radii, ScrollbarMetrics } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type ScrollbarInsets = {
  insetTop?: number;
  insetBottom?: number;
};

export type ScrollbarProps = ScrollbarInsets & {
  viewportHeight: number;
  contentHeight: number;
  scrollY: Animated.Value;
  onScrollToOffset: (offset: number) => void;
};

export function useScrollbar(scrollToOffset: (offset: number) => void, insets?: ScrollbarInsets) {
  const insetTop = insets?.insetTop ?? ScrollbarMetrics.insetVertical;
  const insetBottom = insets?.insetBottom ?? ScrollbarMetrics.insetVertical;

  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [scrollY] = useState(() => new Animated.Value(0));

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const nextHeight = event.nativeEvent.layout.height;
    setViewportHeight((prev) => (prev === nextHeight ? prev : nextHeight));
  }, []);

  const handleContentSizeChange = useCallback((_width: number, nextHeight: number) => {
    setContentHeight((prev) => (prev === nextHeight ? prev : nextHeight));
  }, []);

  // Native-driven scroll mapping keeps normal scrolling off the JS thread and avoids bridge
  // traffic on every frame.
  const handleScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
      }),
    [scrollY]
  );

  const handleScrollToOffset = useCallback(
    (offset: number) => {
      scrollY.setValue(offset);
      scrollToOffset(offset);
    },
    [scrollToOffset, scrollY]
  );

  const resetScrollPosition = useCallback(() => {
    scrollY.setValue(0);
    scrollToOffset(0);
  }, [scrollToOffset, scrollY]);

  const scrollbarProps = useMemo<ScrollbarProps>(
    () => ({
      viewportHeight,
      contentHeight,
      scrollY,
      insetTop,
      insetBottom,
      onScrollToOffset: handleScrollToOffset,
    }),
    [viewportHeight, contentHeight, scrollY, insetTop, insetBottom, handleScrollToOffset]
  );

  const trackHeight = Math.max(0, viewportHeight - insetTop - insetBottom);
  const hasOverflow =
    contentHeight > viewportHeight + ScrollbarMetrics.overflowEpsilon && trackHeight > 0;
  const maxScroll = Math.max(0, contentHeight - viewportHeight);

  return {
    hasOverflow,
    maxScroll,
    handleLayout,
    handleContentSizeChange,
    handleScroll,
    resetScrollPosition,
    scrollbarProps,
  };
}

type ScrollbarTrackProps = {
  scrollY: Animated.Value;
  insetTop: number;
  insetBottom: number;
  thumbHeight: number;
  maxScroll: number;
  maxTravel: number;
  onScrollToOffset: (offset: number) => void;
};

const ScrollbarTrack = memo(function ScrollbarTrack({
  scrollY,
  insetTop,
  insetBottom,
  thumbHeight,
  maxScroll,
  maxTravel,
  onScrollToOffset,
}: ScrollbarTrackProps) {
  const theme = useTheme();
  const [dragging, setDragging] = useState(false);

  const dragMetricsRef = useRef({ maxScroll: 0, maxTravel: 0, thumbHeight: 0 });
  const dragStartRef = useRef(0);
  const onScrollToOffsetRef = useRef(onScrollToOffset);
  const [panResponder, setPanResponder] = useState<PanResponderInstance | null>(null);

  useEffect(() => {
    dragMetricsRef.current = { maxScroll, maxTravel, thumbHeight };
    onScrollToOffsetRef.current = onScrollToOffset;
  }, [maxScroll, maxTravel, thumbHeight, onScrollToOffset]);

  useEffect(() => {
    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => dragMetricsRef.current.maxTravel > 0,
      onMoveShouldSetPanResponder: () => dragMetricsRef.current.maxTravel > 0,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        setDragging(true);
        const {
          maxScroll: currentMaxScroll,
          maxTravel: currentMaxTravel,
          thumbHeight: currentThumb,
        } = dragMetricsRef.current;
        if (currentMaxTravel <= 0) {
          return;
        }
        const initialThumbTop = clamp(
          event.nativeEvent.locationY - currentThumb / 2,
          0,
          currentMaxTravel
        );
        dragStartRef.current = initialThumbTop;
        onScrollToOffsetRef.current((initialThumbTop / currentMaxTravel) * currentMaxScroll);
      },
      onPanResponderMove: (_event, gestureState) => {
        const { maxScroll: currentMaxScroll, maxTravel: currentMaxTravel } = dragMetricsRef.current;
        if (currentMaxTravel <= 0) {
          return;
        }
        const nextThumbTop = clamp(dragStartRef.current + gestureState.dy, 0, currentMaxTravel);
        onScrollToOffsetRef.current((nextThumbTop / currentMaxTravel) * currentMaxScroll);
      },
      onPanResponderRelease: () => setDragging(false),
      onPanResponderTerminate: () => setDragging(false),
    });
    setPanResponder(responder);
  }, []);

  const thumbTranslateY = useMemo(
    () =>
      scrollY.interpolate({
        inputRange: [0, Math.max(1, maxScroll)],
        outputRange: [0, Math.max(0, maxTravel)],
        extrapolate: 'clamp',
      }),
    [scrollY, maxScroll, maxTravel]
  );

  return (
    <View
      pointerEvents="box-only"
      {...(panResponder?.panHandlers ?? {})}
      accessibilityRole="adjustable"
      accessibilityLabel="Scroll bar"
      style={[
        styles.touchArea,
        {
          top: insetTop,
          bottom: insetBottom,
        },
      ]}>
      <View style={[styles.track, { backgroundColor: theme.border }]}>
        <Animated.View
          style={[
            styles.thumb,
            {
              height: thumbHeight,
              backgroundColor: dragging ? theme.textSecondary : theme.textTertiary,
              transform: [{ translateY: thumbTranslateY }],
            },
          ]}
        />
      </View>
    </View>
  );
});

export const Scrollbar = memo(function Scrollbar({
  viewportHeight,
  contentHeight,
  scrollY,
  insetTop = ScrollbarMetrics.insetVertical,
  insetBottom = ScrollbarMetrics.insetVertical,
  onScrollToOffset,
}: ScrollbarProps) {
  const trackHeight = Math.max(0, viewportHeight - insetTop - insetBottom);
  const hasOverflow =
    contentHeight > viewportHeight + ScrollbarMetrics.overflowEpsilon && trackHeight > 0;

  if (!hasOverflow) {
    return null;
  }

  const thumbHeight = Math.min(
    trackHeight,
    Math.max(ScrollbarMetrics.minThumbHeight, (viewportHeight / contentHeight) * trackHeight)
  );
  const maxScroll = Math.max(0, contentHeight - viewportHeight);
  const maxTravel = Math.max(0, trackHeight - thumbHeight);

  return (
    <ScrollbarTrack
      scrollY={scrollY}
      insetTop={insetTop}
      insetBottom={insetBottom}
      thumbHeight={thumbHeight}
      maxScroll={maxScroll}
      maxTravel={maxTravel}
      onScrollToOffset={onScrollToOffset}
    />
  );
});

const styles = StyleSheet.create({
  touchArea: {
    position: 'absolute',
    right: ScrollbarMetrics.insetRight,
    width: ScrollbarMetrics.touchWidth,
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
  },
  track: {
    width: ScrollbarMetrics.trackWidth,
    height: '100%',
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  thumb: {
    width: ScrollbarMetrics.trackWidth,
    borderRadius: Radii.pill,
  },
});
