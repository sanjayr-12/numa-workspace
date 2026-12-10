import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  type GestureResponderEvent,
  type PanResponderInstance,
} from 'react-native';

const DRAG_START_THRESHOLD_PX = 8;
const AUTO_SCROLL_STEP_PX = 12;
const AUTO_SCROLL_THROTTLE_MS = 24;

type DragItem = {
  packageName: string;
};

type UseDragReorderOptions<T extends DragItem> = {
  items: readonly T[];
  rowHeight: number;
  enabled: boolean;
  onCommitOrder: (orderedPackages: string[]) => void;
  onTapWithoutDrag?: (packageName: string) => void;
  onDragStart?: () => void;
  getBounds?: () => {
    topY: number;
    bottomY: number;
    scrollOffset: number;
    maxScroll: number;
    scrollTo: (offset: number) => void;
  } | null;
};

type DragInternalState<T extends DragItem> = {
  active: boolean;
  captured: boolean;
  dragged: boolean;
  packageName: string;
  currentIndex: number;
  anchorPageY: number;
  working: T[];
  lastAutoScrollMs: number;
};

export function useDragReorder<T extends DragItem>({
  items,
  rowHeight,
  enabled,
  onCommitOrder,
  onTapWithoutDrag,
  onDragStart,
  getBounds,
}: UseDragReorderOptions<T>) {
  const [dragPackage, setDragPackage] = useState<string | null>(null);
  const [workingItems, setWorkingItems] = useState<T[] | null>(null);
  const [dragTranslateY] = useState(() => new Animated.Value(0));
  const [responder, setResponder] = useState<PanResponderInstance | null>(null);

  const itemsRef = useRef(items);
  const rowHeightRef = useRef(rowHeight);
  const enabledRef = useRef(enabled);
  const onCommitOrderRef = useRef(onCommitOrder);
  const onTapWithoutDragRef = useRef(onTapWithoutDrag);
  const onDragStartRef = useRef(onDragStart);
  const getBoundsRef = useRef(getBounds);

  const lastTouchPageYRef = useRef(0);
  const stateRef = useRef<DragInternalState<T>>({
    active: false,
    captured: false,
    dragged: false,
    packageName: '',
    currentIndex: -1,
    anchorPageY: 0,
    working: [],
    lastAutoScrollMs: 0,
  });

  useEffect(() => {
    itemsRef.current = items;
    rowHeightRef.current = rowHeight;
    enabledRef.current = enabled;
    onCommitOrderRef.current = onCommitOrder;
    onTapWithoutDragRef.current = onTapWithoutDrag;
    onDragStartRef.current = onDragStart;
    getBoundsRef.current = getBounds;
  }, [items, rowHeight, enabled, onCommitOrder, onTapWithoutDrag, onDragStart, getBounds]);

  const finishInteraction = useCallback(() => {
    const current = stateRef.current;
    if (!current.active) {
      return;
    }
    const { dragged, packageName, working } = current;
    current.active = false;
    current.captured = false;
    current.dragged = false;
    current.packageName = '';
    current.currentIndex = -1;
    current.working = [];
    dragTranslateY.setValue(0);
    setDragPackage(null);
    setWorkingItems(null);

    if (dragged) {
      onCommitOrderRef.current(working.map((item) => item.packageName));
    } else if (packageName) {
      onTapWithoutDragRef.current?.(packageName);
    }
  }, [dragTranslateY]);

  useEffect(() => {
    const instance = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (event) => {
        const current = stateRef.current;
        if (!current.active || !enabledRef.current) {
          return false;
        }
        return Math.abs(event.nativeEvent.pageY - current.anchorPageY) >= DRAG_START_THRESHOLD_PX;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const current = stateRef.current;
        current.captured = true;
        current.dragged = true;
        onDragStartRef.current?.();
      },
      onPanResponderMove: (event) => {
        const current = stateRef.current;
        if (!current.active) {
          return;
        }

        const height = rowHeightRef.current;
        const rawPageY = event.nativeEvent.pageY;
        lastTouchPageYRef.current = rawPageY;

        const bounds = getBoundsRef.current?.();
        if (bounds && bounds.maxScroll > 0) {
          const now = Date.now();
          if (now - current.lastAutoScrollMs >= AUTO_SCROLL_THROTTLE_MS) {
            if (rawPageY < bounds.topY + height && bounds.scrollOffset > 0) {
              const nextOffset = Math.max(0, bounds.scrollOffset - AUTO_SCROLL_STEP_PX);
              const moved = bounds.scrollOffset - nextOffset;
              if (moved > 0) {
                bounds.scrollTo(nextOffset);
                current.anchorPageY += moved;
                current.lastAutoScrollMs = now;
              }
            } else if (
              rawPageY > bounds.bottomY - height &&
              bounds.scrollOffset < bounds.maxScroll
            ) {
              const nextOffset = Math.min(
                bounds.maxScroll,
                bounds.scrollOffset + AUTO_SCROLL_STEP_PX
              );
              const moved = nextOffset - bounds.scrollOffset;
              if (moved > 0) {
                bounds.scrollTo(nextOffset);
                current.anchorPageY -= moved;
                current.lastAutoScrollMs = now;
              }
            }
          }
        }

        let deltaY = rawPageY - current.anchorPageY;
        let didSwap = false;

        while (deltaY >= height * 0.5 && current.currentIndex < current.working.length - 1) {
          const nextIndex = current.currentIndex + 1;
          const temp = current.working[current.currentIndex];
          current.working[current.currentIndex] = current.working[nextIndex];
          current.working[nextIndex] = temp;
          current.currentIndex = nextIndex;
          current.anchorPageY += height;
          deltaY -= height;
          didSwap = true;
        }

        while (deltaY <= -height * 0.5 && current.currentIndex > 0) {
          const prevIndex = current.currentIndex - 1;
          const temp = current.working[current.currentIndex];
          current.working[current.currentIndex] = current.working[prevIndex];
          current.working[prevIndex] = temp;
          current.currentIndex = prevIndex;
          current.anchorPageY -= height;
          deltaY += height;
          didSwap = true;
        }

        if (current.currentIndex === 0 && deltaY < 0) {
          deltaY = 0;
        } else if (current.currentIndex === current.working.length - 1 && deltaY > 0) {
          deltaY = 0;
        }

        dragTranslateY.setValue(deltaY);

        if (didSwap) {
          setWorkingItems([...current.working]);
        }
      },
      onPanResponderRelease: () => {
        finishInteraction();
      },
      onPanResponderTerminate: () => {
        finishInteraction();
      },
    });

    setResponder(instance);
  }, [dragTranslateY, finishInteraction]);

  const handleTouchStart = useCallback((event: GestureResponderEvent) => {
    lastTouchPageYRef.current = event.nativeEvent.pageY;
  }, []);

  const handleTouchMove = useCallback((event: GestureResponderEvent) => {
    lastTouchPageYRef.current = event.nativeEvent.pageY;
  }, []);

  const startArmed = useCallback(
    (packageName: string) => {
      if (!enabledRef.current) {
        onTapWithoutDragRef.current?.(packageName);
        return;
      }
      const list = itemsRef.current;
      const index = list.findIndex((item) => item.packageName === packageName);
      if (index === -1 || list.length < 2) {
        onTapWithoutDragRef.current?.(packageName);
        return;
      }

      dragTranslateY.setValue(0);
      stateRef.current = {
        active: true,
        captured: false,
        dragged: false,
        packageName,
        currentIndex: index,
        anchorPageY: lastTouchPageYRef.current,
        working: [...list],
        lastAutoScrollMs: 0,
      };
      setDragPackage(packageName);
      setWorkingItems(null);
    },
    [dragTranslateY]
  );

  const releaseIfUnmoved = useCallback(() => {
    const current = stateRef.current;
    if (current.active && !current.captured) {
      finishInteraction();
    }
  }, [finishInteraction]);

  return {
    dragPackage,
    workingItems,
    dragTranslateY,
    dragHandlers: responder ? responder.panHandlers : {},
    touchTrackingHandlers: {
      onTouchStart: handleTouchStart,
      onTouchMove: handleTouchMove,
    },
    startArmed,
    releaseIfUnmoved,
  };
}
