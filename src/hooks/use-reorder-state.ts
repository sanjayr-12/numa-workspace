import { useCallback, useEffect } from 'react';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

export type ReorderSharedState = {
  order: SharedValue<string[]>;
  activeId: SharedValue<string | null>;
  startX: SharedValue<number>;
  startY: SharedValue<number>;
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
  targetIndex: SharedValue<number>;
  settling: SharedValue<boolean>;
  dragToken: SharedValue<number>;
  initialOrder: SharedValue<string[]>;
};

type UseReorderStateResult = ReorderSharedState & {
  commit: (orderedIds: string[]) => void;
  setActive: (active: boolean) => void;
};

function syncOrderWhenIdle(
  ids: string[],
  activeId: SharedValue<string | null>,
  order: SharedValue<string[]>
) {
  'worklet';
  if (activeId.value === null) {
    order.value = ids;
  }
}

/**
 * Shared values for one reorder surface. The visual order is kept as an array of ids on the UI
 * thread, so the item components never depend on React state for their positions.
 */
export function useReorderState(
  ids: readonly string[],
  onCommit: (orderedIds: string[]) => void,
  onDragActiveChange?: (active: boolean) => void
): UseReorderStateResult {
  const order = useSharedValue<string[]>([...ids]);
  const activeId = useSharedValue<string | null>(null);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const targetIndex = useSharedValue(0);
  const settling = useSharedValue(false);
  const dragToken = useSharedValue(0);
  const initialOrder = useSharedValue<string[]>([...ids]);

  useEffect(() => {
    scheduleOnUI(syncOrderWhenIdle, [...ids], activeId, order);
  }, [activeId, ids, order]);

  const commit = useCallback(
    (orderedIds: string[]) => {
      onCommit(orderedIds);
    },
    [onCommit]
  );

  const setActive = useCallback(
    (active: boolean) => {
      onDragActiveChange?.(active);
    },
    [onDragActiveChange]
  );

  return {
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
  };
}
