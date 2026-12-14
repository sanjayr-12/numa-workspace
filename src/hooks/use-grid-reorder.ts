import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, type PanResponderInstance } from 'react-native';

const DRAG_START_THRESHOLD_PX = 6;

export type GridReorderMetrics = {
  columns: number;
  tileWidth: number;
  tileHeight: number;
  gap: number;
  rowCount: number;
};

type GridItem = {
  id: string;
};

type GridOrigin = {
  x: number;
  y: number;
};

type UseGridReorderOptions<T extends GridItem> = {
  items: readonly T[];
  enabled: boolean;
  metrics: GridReorderMetrics;
  onCommitOrder: (orderedIds: string[]) => void;
  onDragStart?: () => void;
  onArmChange?: (active: boolean) => void;
};

type DragState<T extends GridItem> = {
  active: boolean;
  captured: boolean;
  dragged: boolean;
  id: string;
  startIndex: number;
  targetIndex: number;
  startX: number;
  startY: number;
  gridX: number;
  gridY: number;
  items: readonly T[];
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function useGridReorder<T extends GridItem>({
  items,
  enabled,
  metrics,
  onCommitOrder,
  onDragStart,
  onArmChange,
}: UseGridReorderOptions<T>) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState(-1);
  const [targetIndex, setTargetIndex] = useState(-1);
  const [hasMoved, setHasMoved] = useState(false);
  const [dragTranslation] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [responder, setResponder] = useState<PanResponderInstance | null>(null);

  const itemsRef = useRef(items);
  const enabledRef = useRef(enabled);
  const metricsRef = useRef(metrics);
  const onCommitOrderRef = useRef(onCommitOrder);
  const onDragStartRef = useRef(onDragStart);
  const onArmChangeRef = useRef(onArmChange);

  const stateRef = useRef<DragState<T>>({
    active: false,
    captured: false,
    dragged: false,
    id: '',
    startIndex: -1,
    targetIndex: -1,
    startX: 0,
    startY: 0,
    gridX: 0,
    gridY: 0,
    items: [],
  });

  useEffect(() => {
    itemsRef.current = items;
    enabledRef.current = enabled;
    metricsRef.current = metrics;
    onCommitOrderRef.current = onCommitOrder;
    onDragStartRef.current = onDragStart;
    onArmChangeRef.current = onArmChange;
  }, [items, enabled, metrics, onCommitOrder, onDragStart, onArmChange]);

  const finishInteraction = useCallback(() => {
    const current = stateRef.current;
    if (!current.active) {
      return;
    }

    const { dragged, startIndex: fromIndex, targetIndex: toIndex, items: dragItems } = current;
    current.active = false;
    current.captured = false;
    current.dragged = false;
    current.id = '';
    current.startIndex = -1;
    current.targetIndex = -1;
    current.items = [];

    dragTranslation.setValue({ x: 0, y: 0 });
    setDragId(null);
    setDragIndex(-1);
    setTargetIndex(-1);
    setHasMoved(false);
    onArmChangeRef.current?.(false);

    if (dragged && fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) {
      const orderedIds = dragItems.map((item) => item.id);
      const [moved] = orderedIds.splice(fromIndex, 1);
      if (moved !== undefined) {
        orderedIds.splice(toIndex, 0, moved);
        onCommitOrderRef.current(orderedIds);
      }
    }
  }, [dragTranslation]);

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
        const dx = event.nativeEvent.pageX - current.startX;
        const dy = event.nativeEvent.pageY - current.startY;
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
        const currentMetrics = metricsRef.current;
        if (!current.active || current.startIndex < 0 || current.items.length === 0) {
          return;
        }
        if (currentMetrics.tileWidth <= 0 || currentMetrics.tileHeight <= 0) {
          return;
        }

        const { columns, gap, rowCount, tileHeight, tileWidth } = currentMetrics;
        const startRow = Math.floor(current.startIndex / columns);
        const startCol = current.startIndex % columns;
        const gridWidth = columns * tileWidth + Math.max(0, columns - 1) * gap;
        const gridHeight = rowCount * tileHeight + Math.max(0, rowCount - 1) * gap;

        const rawX = event.nativeEvent.pageX - current.startX;
        const rawY = event.nativeEvent.pageY - current.startY;
        const tileX = startCol * (tileWidth + gap) + rawX;
        const tileY = startRow * (tileHeight + gap) + rawY;
        const clampedX = clamp(tileX, 0, Math.max(0, gridWidth - tileWidth));
        const clampedY = clamp(tileY, 0, Math.max(0, gridHeight - tileHeight));

        dragTranslation.setValue({
          x: clampedX - startCol * (tileWidth + gap),
          y: clampedY - startRow * (tileHeight + gap),
        });

        const column = clamp(
          Math.floor((event.nativeEvent.pageX - current.gridX) / (tileWidth + gap)),
          0,
          columns - 1
        );
        const row = clamp(
          Math.floor((event.nativeEvent.pageY - current.gridY) / (tileHeight + gap)),
          0,
          rowCount - 1
        );
        const nextTarget = clamp(row * columns + column, 0, Math.max(0, current.items.length - 1));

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
  }, [enabled, dragTranslation, finishInteraction]);

  useEffect(() => {
    if (!enabled && stateRef.current.active) {
      finishInteraction();
    }
  }, [enabled, finishInteraction]);

  const arm = useCallback(
    (id: string, startX: number, startY: number, origin: GridOrigin) => {
      if (!enabledRef.current) {
        return false;
      }
      const list = itemsRef.current;
      if (list.length < 2) {
        return false;
      }
      const index = list.findIndex((item) => item.id === id);
      if (index === -1) {
        return false;
      }

      dragTranslation.setValue({ x: 0, y: 0 });
      stateRef.current = {
        active: true,
        captured: false,
        dragged: false,
        id,
        startIndex: index,
        targetIndex: index,
        startX,
        startY,
        gridX: origin.x,
        gridY: origin.y,
        items: [...list],
      };
      setDragId(id);
      setDragIndex(index);
      setTargetIndex(index);
      setHasMoved(false);
      onArmChangeRef.current?.(true);
      return true;
    },
    [dragTranslation]
  );

  const releaseIfUnmoved = useCallback(() => {
    const current = stateRef.current;
    if (current.active && !current.captured) {
      finishInteraction();
    }
  }, [finishInteraction]);

  return {
    dragId,
    dragIndex,
    targetIndex,
    hasMoved,
    dragTranslation,
    panHandlers: enabled ? responder?.panHandlers : undefined,
    arm,
    releaseIfUnmoved,
  };
}
