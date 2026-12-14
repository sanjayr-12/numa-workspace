import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  type GestureResponderEvent,
  type PanResponderInstance,
} from 'react-native';

const DRAG_START_THRESHOLD_PX = 6;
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
  onArmChange?: (armed: boolean) => void;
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
  startIndex: number;
  targetIndex: number;
  anchorPageX: number;
  anchorPageY: number;
  items: T[];
  lastAutoScrollMs: number;
};

function movePackageOrder<T extends DragItem>(
  list: readonly T[],
  fromIndex: number,
  toIndex: number
): string[] {
  const next = list.map((item) => item.packageName);
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  return next;
}

export function useDragReorder<T extends DragItem>({
  items,
  rowHeight,
  enabled,
  onCommitOrder,
  onTapWithoutDrag,
  onDragStart,
  onArmChange,
  getBounds,
}: UseDragReorderOptions<T>) {
  const [dragPackage, setDragPackage] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState(-1);
  const [targetIndex, setTargetIndex] = useState(-1);
  const [hasMoved, setHasMoved] = useState(false);
  const [dragTranslateY] = useState(() => new Animated.Value(0));
  const [responder, setResponder] = useState<PanResponderInstance | null>(null);

  const itemsRef = useRef(items);
  const rowHeightRef = useRef(rowHeight);
  const enabledRef = useRef(enabled);
  const onCommitOrderRef = useRef(onCommitOrder);
  const onTapWithoutDragRef = useRef(onTapWithoutDrag);
  const onDragStartRef = useRef(onDragStart);
  const onArmChangeRef = useRef(onArmChange);
  const getBoundsRef = useRef(getBounds);

  const lastTouchRef = useRef({ pageX: 0, pageY: 0 });
  const stateRef = useRef<DragInternalState<T>>({
    active: false,
    captured: false,
    dragged: false,
    packageName: '',
    startIndex: -1,
    targetIndex: -1,
    anchorPageX: 0,
    anchorPageY: 0,
    items: [],
    lastAutoScrollMs: 0,
  });

  useEffect(() => {
    itemsRef.current = items;
    rowHeightRef.current = rowHeight;
    enabledRef.current = enabled;
    onCommitOrderRef.current = onCommitOrder;
    onTapWithoutDragRef.current = onTapWithoutDrag;
    onDragStartRef.current = onDragStart;
    onArmChangeRef.current = onArmChange;
    getBoundsRef.current = getBounds;
  }, [
    items,
    rowHeight,
    enabled,
    onCommitOrder,
    onTapWithoutDrag,
    onDragStart,
    onArmChange,
    getBounds,
  ]);

  const finishInteraction = useCallback(() => {
    const current = stateRef.current;
    if (!current.active) {
      return;
    }

    const { dragged, startIndex: fromIndex, targetIndex: toIndex, items: dragList } = current;
    current.active = false;
    current.captured = false;
    current.dragged = false;
    current.packageName = '';
    current.startIndex = -1;
    current.targetIndex = -1;
    current.items = [];

    dragTranslateY.setValue(0);
    setDragPackage(null);
    setDragIndex(-1);
    setTargetIndex(-1);
    setHasMoved(false);
    onArmChangeRef.current?.(false);

    if (dragged && fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) {
      onCommitOrderRef.current(movePackageOrder(dragList, fromIndex, toIndex));
    }
  }, [dragTranslateY]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const instance = PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (event) => {
        const current = stateRef.current;
        if (!current.active || !enabledRef.current) {
          return false;
        }
        const dx = event.nativeEvent.pageX - current.anchorPageX;
        const dy = event.nativeEvent.pageY - current.anchorPageY;
        return Math.hypot(dx, dy) >= DRAG_START_THRESHOLD_PX;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const current = stateRef.current;
        if (!current.active) {
          return;
        }
        current.captured = true;
        current.dragged = true;
        setHasMoved(true);
        onDragStartRef.current?.();
      },
      onPanResponderMove: (event) => {
        const current = stateRef.current;
        if (!current.active || current.startIndex < 0 || current.items.length === 0) {
          return;
        }

        const height = rowHeightRef.current;
        const rawPageY = event.nativeEvent.pageY;
        lastTouchRef.current = {
          pageX: event.nativeEvent.pageX,
          pageY: rawPageY,
        };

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

        const minDelta = -current.startIndex * height;
        const maxDelta = (current.items.length - 1 - current.startIndex) * height;
        const clampedDelta = Math.max(minDelta, Math.min(maxDelta, rawPageY - current.anchorPageY));

        dragTranslateY.setValue(clampedDelta);

        const nextTarget = Math.max(
          0,
          Math.min(current.items.length - 1, Math.round(current.startIndex + clampedDelta / height))
        );
        if (nextTarget !== current.targetIndex) {
          current.targetIndex = nextTarget;
          setTargetIndex(nextTarget);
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
  }, [enabled, dragTranslateY, finishInteraction]);

  useEffect(() => {
    if (!enabled && stateRef.current.active) {
      finishInteraction();
    }
  }, [enabled, finishInteraction]);

  const handleTouchStart = useCallback((event: GestureResponderEvent) => {
    lastTouchRef.current = {
      pageX: event.nativeEvent.pageX,
      pageY: event.nativeEvent.pageY,
    };
  }, []);

  const handleTouchMove = useCallback((event: GestureResponderEvent) => {
    lastTouchRef.current = {
      pageX: event.nativeEvent.pageX,
      pageY: event.nativeEvent.pageY,
    };
  }, []);

  const releaseIfUnmoved = useCallback(() => {
    const current = stateRef.current;
    if (current.active && !current.captured) {
      finishInteraction();
    }
  }, [finishInteraction]);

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
        startIndex: index,
        targetIndex: index,
        anchorPageX: lastTouchRef.current.pageX,
        anchorPageY: lastTouchRef.current.pageY,
        items: [...list],
        lastAutoScrollMs: 0,
      };
      setDragPackage(packageName);
      setDragIndex(index);
      setTargetIndex(index);
      setHasMoved(false);
      onArmChangeRef.current?.(true);
      onTapWithoutDragRef.current?.(packageName);
    },
    [dragTranslateY]
  );

  return {
    dragPackage,
    dragIndex,
    targetIndex,
    hasMoved,
    dragTranslateY,
    dragHandlers: enabled && responder ? responder.panHandlers : {},
    touchTrackingHandlers: enabled
      ? {
          onTouchStart: handleTouchStart,
          onTouchMove: handleTouchMove,
          onTouchEnd: releaseIfUnmoved,
          onTouchCancel: releaseIfUnmoved,
        }
      : undefined,
    startArmed,
    releaseIfUnmoved,
  };
}
