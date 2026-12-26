import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  scrollTo,
  useAnimatedRef,
  useFrameCallback,
  useScrollOffset,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ArrangeAppRow } from '@/components/arrange-app-row';
import { APP_ROW_HEIGHT, type AppGridItem } from '@/components/app-grid';
import { Scrollbar, useScrollbar } from '@/components/scrollbar';
import { Spacing } from '@/constants/theme';
import { useReorderState } from '@/hooks/use-reorder-state';
import { clampDragOffset, clampNumber, dragTargetIndex, moveId } from '@/hooks/reorder-utils';
import { useTheme } from '@/hooks/use-theme';

const LONG_PRESS_DRAG_MS = 180;
const AUTO_SCROLL_EDGE_PX = APP_ROW_HEIGHT;
const AUTO_SCROLL_MIN_SPEED_PX = 90;
const AUTO_SCROLL_MAX_SPEED_PX = 640;

type ArrangeAppListProps = {
  items: AppGridItem[];
  showIcons: boolean;
  onReorder: (orderedIds: string[]) => void;
  onDragActiveChange: (active: boolean) => void;
  shake: SharedValue<number>;
  scrollable?: boolean;
};

export const ArrangeAppList = memo(function ArrangeAppList({
  items,
  showIcons,
  onReorder,
  onDragActiveChange,
  shake,
  scrollable = false,
}: ArrangeAppListProps) {
  const theme = useTheme();
  const scrollRef = useAnimatedRef<ScrollViewInstance>();
  const viewportHeight = useSharedValue(0);
  const scrollOffset = useSharedValue(0);
  const contentHeight = useSharedValue(items.length * APP_ROW_HEIGHT + Spacing.five);
  useScrollOffset(scrollable ? scrollRef : undefined, scrollOffset);
  const ids = useMemo(() => items.map((item) => item.itemId), [items]);
  const count = items.length;
  const height = count * APP_ROW_HEIGHT;
  const [isDragging, setIsDragging] = useState(false);

  const scrollToOffset = useCallback(
    (offset: number) => {
      scrollOffset.value = offset;
      scrollRef.current?.scrollTo({ x: 0, y: offset, animated: false });
    },
    [scrollOffset, scrollRef]
  );
  const { handleLayout, handleContentSizeChange, handleScroll, scrollbarProps } =
    useScrollbar(scrollToOffset);

  const handleViewportLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewportHeight.value = event.nativeEvent.layout.height;
      handleLayout(event);
    },
    [handleLayout, viewportHeight]
  );

  useEffect(() => {
    contentHeight.value = height + Spacing.five;
  }, [contentHeight, height]);

  const handleDragActiveChange = useCallback(
    (active: boolean) => {
      if (scrollable) {
        setIsDragging(active);
      }
      onDragActiveChange(active);
    },
    [onDragActiveChange, scrollable]
  );

  const {
    order,
    activeId,
    startX,
    startY,
    dragX,
    dragY,
    targetIndex,
    settling,
    dragToken,
    initialOrder,
    commit,
    setActive,
  } = useReorderState(ids, onReorder, handleDragActiveChange);

  const startScroll = useSharedValue(0);
  const fingerY = useSharedValue(0);
  const dragTranslationY = useSharedValue(0);

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(count > 1)
      .minDistance(2);
    if (scrollable) {
      pan.activateAfterLongPress(LONG_PRESS_DRAG_MS);
    }
    return pan
      .onStart((event) => {
        const touchY = event.y - event.translationY;
        const index = clampNumber(
          Math.floor((touchY + scrollOffset.value) / APP_ROW_HEIGHT),
          0,
          count - 1
        );
        const id = order.value[index];
        if (!id) {
          return;
        }
        if (settling.value) {
          scheduleOnRN(commit, order.value.slice());
        }
        dragToken.value += 1;
        cancelAnimation(dragX);
        cancelAnimation(dragY);
        initialOrder.value = order.value.slice();
        activeId.value = id;
        startX.value = 0;
        startY.value = index * APP_ROW_HEIGHT;
        dragX.value = 0;
        dragY.value = 0;
        targetIndex.value = index;
        settling.value = false;
        startScroll.value = scrollOffset.value;
        fingerY.value = event.y;
        dragTranslationY.value = 0;
        scheduleOnRN(setActive, true);
      })
      .onUpdate((event) => {
        const id = activeId.value;
        if (!id) {
          return;
        }
        fingerY.value = event.y;
        dragTranslationY.value = event.translationY;
        const startIndex = Math.round(startY.value / APP_ROW_HEIGHT);
        const nextDrag = clampDragOffset(
          startIndex,
          event.translationY,
          scrollOffset.value - startScroll.value,
          APP_ROW_HEIGHT,
          count
        );
        dragY.value = nextDrag;

        const target = dragTargetIndex(startY.value, nextDrag, APP_ROW_HEIGHT, count);
        if (target !== targetIndex.value) {
          targetIndex.value = target;
          order.value = moveId(order.value, id, target);
        }
      })
      .onEnd((_event, success) => {
        const id = activeId.value;
        if (!id) {
          return;
        }
        if (!success) {
          dragToken.value += 1;
          activeId.value = null;
          order.value = initialOrder.value.slice();
          dragX.value = 0;
          dragY.value = 0;
          settling.value = false;
          scheduleOnRN(setActive, false);
          return;
        }
        let changed = false;
        for (let index = 0; index < order.value.length; index += 1) {
          if (order.value[index] !== initialOrder.value[index]) {
            changed = true;
            break;
          }
        }
        const token = dragToken.value;
        settling.value = true;
        const target = order.value.indexOf(id);
        const targetY = target * APP_ROW_HEIGHT;
        cancelAnimation(dragY);
        dragY.value = withTiming(targetY - startY.value, { duration: 160 }, (finished) => {
          if (dragToken.value !== token) {
            return;
          }
          if (!finished) {
            activeId.value = null;
            order.value = initialOrder.value.slice();
            dragX.value = 0;
            dragY.value = 0;
            settling.value = false;
            scheduleOnRN(setActive, false);
            return;
          }
          if (changed) {
            scheduleOnRN(commit, order.value.slice());
          }
          activeId.value = null;
          dragX.value = 0;
          dragY.value = 0;
          settling.value = false;
          scheduleOnRN(setActive, false);
        });
      })
      .onFinalize((_event, success) => {
        if (activeId.value === null || (success && settling.value)) {
          return;
        }
        dragToken.value += 1;
        activeId.value = null;
        order.value = initialOrder.value.slice();
        dragX.value = 0;
        dragY.value = 0;
        settling.value = false;
        scheduleOnRN(setActive, false);
      });
  }, [
    activeId,
    commit,
    count,
    dragToken,
    dragTranslationY,
    dragX,
    dragY,
    fingerY,
    initialOrder,
    order,
    scrollOffset,
    scrollable,
    setActive,
    settling,
    startScroll,
    startX,
    startY,
    targetIndex,
  ]);

  const handleFrame = useCallback(
    (frameInfo: { timeSincePreviousFrame: number | null }) => {
      'worklet';
      if (!scrollable) {
        return;
      }
      const id = activeId.value;
      if (id === null) {
        return;
      }
      const viewport = viewportHeight.value;
      if (viewport <= 0) {
        return;
      }
      const y = fingerY.value;
      let direction = 0;
      let strength = 0;
      if (y < AUTO_SCROLL_EDGE_PX) {
        direction = -1;
        strength = (AUTO_SCROLL_EDGE_PX - y) / AUTO_SCROLL_EDGE_PX;
      } else if (y > viewport - AUTO_SCROLL_EDGE_PX) {
        direction = 1;
        strength = (y - (viewport - AUTO_SCROLL_EDGE_PX)) / AUTO_SCROLL_EDGE_PX;
      }
      if (direction === 0) {
        return;
      }
      const maxScroll = Math.max(0, contentHeight.value - viewport);
      if (maxScroll <= 0) {
        return;
      }
      const seconds = Math.min(32, frameInfo.timeSincePreviousFrame ?? 16) / 1000;
      const speed =
        AUTO_SCROLL_MIN_SPEED_PX +
        clampNumber(strength, 0, 1) * (AUTO_SCROLL_MAX_SPEED_PX - AUTO_SCROLL_MIN_SPEED_PX);
      const nextScroll = clampNumber(
        scrollOffset.value + direction * speed * seconds,
        0,
        maxScroll
      );
      if (nextScroll === scrollOffset.value) {
        return;
      }
      scrollOffset.value = nextScroll;
      scrollTo(scrollRef, 0, nextScroll, false);

      const startIndex = Math.round(startY.value / APP_ROW_HEIGHT);
      const nextDrag = clampDragOffset(
        startIndex,
        dragTranslationY.value,
        nextScroll - startScroll.value,
        APP_ROW_HEIGHT,
        count
      );
      dragY.value = nextDrag;
      const target = dragTargetIndex(startY.value, nextDrag, APP_ROW_HEIGHT, count);
      if (target !== targetIndex.value) {
        targetIndex.value = target;
        order.value = moveId(order.value, id, target);
      }
    },
    [
      activeId,
      contentHeight,
      count,
      dragTranslationY,
      dragY,
      fingerY,
      order,
      scrollOffset,
      scrollRef,
      scrollable,
      startScroll,
      startY,
      targetIndex,
      viewportHeight,
    ]
  );
  const frameCallback = useFrameCallback(handleFrame, false);

  useEffect(() => {
    frameCallback.setActive(scrollable && isDragging);
    return () => {
      frameCallback.setActive(false);
    };
  }, [frameCallback, isDragging, scrollable]);

  const rows = items.map((item, index) => (
    <ArrangeAppRow
      key={item.itemId}
      item={item}
      index={index}
      showIcons={showIcons}
      order={order}
      activeId={activeId}
      startY={startY}
      dragY={dragY}
      shake={shake}
      activeBackground={theme.backgroundElement}
    />
  ));

  if (!scrollable) {
    return (
      <GestureDetector gesture={gesture}>
        <View style={[styles.container, { height }]}>{rows}</View>
      </GestureDetector>
    );
  }

  return (
    <View style={styles.viewport} onLayout={handleViewportLayout}>
      <GestureDetector gesture={gesture}>
        <Animated.ScrollView
          ref={scrollRef}
          style={styles.scroller}
          contentContainerStyle={styles.scrollContent}
          scrollEnabled={!isDragging}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          removeClippedSubviews={false}
          onContentSizeChange={handleContentSizeChange}
          onScroll={handleScroll}>
          <View style={[styles.container, { height }]}>{rows}</View>
        </Animated.ScrollView>
      </GestureDetector>
      <Scrollbar {...scrollbarProps} />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    width: '100%',
  },
  viewport: {
    flex: 1,
    position: 'relative',
  },
  scroller: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: Spacing.five,
  },
});
