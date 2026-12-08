import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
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
  thumbTranslateY: Animated.Value;
  onScrollToOffset: (offset: number) => void;
};

export function useScrollbar(scrollToOffset: (offset: number) => void, insets?: ScrollbarInsets) {
  const insetTop = insets?.insetTop ?? ScrollbarMetrics.insetVertical;
  const insetBottom = insets?.insetBottom ?? ScrollbarMetrics.insetVertical;

  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [thumbTranslateY] = useState(() => new Animated.Value(0));

  const scrollOffsetRef = useRef(0);
  const viewportRef = useRef(0);
  const contentRef = useRef(0);

  const syncThumb = useCallback(
    (offset: number, viewport: number, content: number) => {
      const trackHeight = Math.max(0, viewport - insetTop - insetBottom);
      const hasOverflow = content > viewport + ScrollbarMetrics.overflowEpsilon && trackHeight > 0;
      if (!hasOverflow) {
        thumbTranslateY.setValue(0);
        return;
      }

      const thumbHeight = Math.min(
        trackHeight,
        Math.max(ScrollbarMetrics.minThumbHeight, (viewport / content) * trackHeight)
      );
      const maxScroll = Math.max(0, content - viewport);
      const maxTravel = Math.max(0, trackHeight - thumbHeight);
      const ratio = maxScroll > 0 ? clamp(offset / maxScroll, 0, 1) : 0;
      thumbTranslateY.setValue(ratio * maxTravel);
    },
    [insetBottom, insetTop, thumbTranslateY]
  );

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = event.nativeEvent.layout.height;
      viewportRef.current = nextHeight;
      setViewportHeight((prev) => (prev === nextHeight ? prev : nextHeight));
      syncThumb(scrollOffsetRef.current, nextHeight, contentRef.current);
    },
    [syncThumb]
  );

  const handleContentSizeChange = useCallback(
    (_width: number, nextHeight: number) => {
      contentRef.current = nextHeight;
      setContentHeight((prev) => (prev === nextHeight ? prev : nextHeight));
      syncThumb(scrollOffsetRef.current, viewportRef.current, nextHeight);
    },
    [syncThumb]
  );

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      scrollOffsetRef.current = contentOffset.y;
      if (contentSize.height !== contentRef.current) {
        contentRef.current = contentSize.height;
        setContentHeight(contentSize.height);
      }
      if (layoutMeasurement.height !== viewportRef.current) {
        viewportRef.current = layoutMeasurement.height;
        setViewportHeight(layoutMeasurement.height);
      }
      syncThumb(contentOffset.y, layoutMeasurement.height, contentSize.height);
    },
    [syncThumb]
  );

  const handleScrollToOffset = useCallback(
    (offset: number) => {
      scrollOffsetRef.current = offset;
      scrollToOffset(offset);
      syncThumb(offset, viewportRef.current, contentRef.current);
    },
    [scrollToOffset, syncThumb]
  );

  const scrollbarProps = useMemo<ScrollbarProps>(
    () => ({
      viewportHeight,
      contentHeight,
      thumbTranslateY,
      insetTop,
      insetBottom,
      onScrollToOffset: handleScrollToOffset,
    }),
    [viewportHeight, contentHeight, thumbTranslateY, insetTop, insetBottom, handleScrollToOffset]
  );

  return {
    handleLayout,
    handleContentSizeChange,
    handleScroll,
    scrollbarProps,
  };
}

export const Scrollbar = memo(function Scrollbar({
  viewportHeight,
  contentHeight,
  thumbTranslateY,
  insetTop = ScrollbarMetrics.insetVertical,
  insetBottom = ScrollbarMetrics.insetVertical,
  onScrollToOffset,
}: ScrollbarProps) {
  const theme = useTheme();
  const [dragging, setDragging] = useState(false);

  const trackHeight = Math.max(0, viewportHeight - insetTop - insetBottom);
  const hasOverflow =
    contentHeight > viewportHeight + ScrollbarMetrics.overflowEpsilon && trackHeight > 0;

  const thumbHeight = hasOverflow
    ? Math.min(
        trackHeight,
        Math.max(ScrollbarMetrics.minThumbHeight, (viewportHeight / contentHeight) * trackHeight)
      )
    : 0;

  const maxScroll = Math.max(0, contentHeight - viewportHeight);
  const maxTravel = Math.max(0, trackHeight - thumbHeight);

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

  if (!hasOverflow) {
    return null;
  }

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
