import { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewInstance,
} from 'react-native';

import { WorkspaceTile } from '@/components/workspace-tile';
import { Grid, Spacing } from '@/constants/theme';
import type { WorkspaceIconId } from '@/constants/workspace-icons';
import { useGridReorder, type GridReorderMetrics } from '@/hooks/use-grid-reorder';

export type WorkspaceTileItem = {
  id: string;
  name: string;
  icon: WorkspaceIconId;
  appCount: number;
};

type WorkspaceGridProps = {
  workspaces: WorkspaceTileItem[];
  onPressWorkspace: (id: string) => void;
  onLongPressWorkspace: (id: string) => void;
  editing?: boolean;
  dragLocked?: boolean;
  onReorder?: (orderedIds: string[]) => void;
  onDragActiveChange?: (active: boolean) => void;
  onPressInWorkspace?: () => void;
  onSizeChange?: (size: { width: number; height: number }) => void;
  shakeRotate?: Animated.AnimatedInterpolation<string | number> | null;
};

const GAP = Spacing.two;

export const WorkspaceGrid = memo(function WorkspaceGrid({
  workspaces,
  onPressWorkspace,
  onLongPressWorkspace,
  editing = false,
  dragLocked = false,
  onReorder,
  onDragActiveChange,
  onPressInWorkspace,
  onSizeChange,
  shakeRotate,
}: WorkspaceGridProps) {
  const containerRef = useRef<ViewInstance>(null);
  const pressSequenceRef = useRef(0);
  const armedRef = useRef(false);
  const [size, setSize] = useState({ width: 0, height: 0 });

  const columns = workspaces.length > 4 ? 3 : 2;
  const rowCount = Math.ceil(workspaces.length / columns);
  const tileWidth = size.width > 0 ? (size.width - GAP * (columns - 1)) / columns : 0;
  const tileHeight =
    size.height > 0 && rowCount > 0 ? (size.height - GAP * (rowCount - 1)) / rowCount : 0;

  const metrics = useMemo<GridReorderMetrics>(
    () => ({ columns, tileWidth, tileHeight, gap: GAP, rowCount }),
    [columns, tileWidth, tileHeight, rowCount]
  );

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      setSize((current) =>
        current.width === width && current.height === height ? current : { width, height }
      );
      onSizeChange?.({ width, height });
    },
    [onSizeChange]
  );

  const handleCommitOrder = useCallback(
    (orderedIds: string[]) => {
      onReorder?.(orderedIds);
    },
    [onReorder]
  );

  const { dragId, dragIndex, targetIndex, dragTranslation, panHandlers, arm, releaseIfUnmoved } =
    useGridReorder({
      items: workspaces,
      enabled: editing && !dragLocked && Boolean(onReorder) && workspaces.length > 1,
      metrics,
      onCommitOrder: handleCommitOrder,
      onArmChange: onDragActiveChange,
    });

  const handleTilePress = useCallback(
    (id: string) => {
      if (!editing) {
        onPressWorkspace(id);
      }
    },
    [editing, onPressWorkspace]
  );

  const handleTileLongPress = useCallback(
    (id: string) => {
      if (!editing) {
        onLongPressWorkspace(id);
      }
    },
    [editing, onLongPressWorkspace]
  );

  const handleTilePressIn = useCallback(
    (id: string, event: GestureResponderEvent) => {
      onPressInWorkspace?.();
      if (!editing || dragLocked || !onReorder) {
        return;
      }

      armedRef.current = false;
      onDragActiveChange?.(true);
      const sequence = pressSequenceRef.current + 1;
      pressSequenceRef.current = sequence;
      const { pageX, pageY } = event.nativeEvent;
      containerRef.current?.measureInWindow((x, y) => {
        if (pressSequenceRef.current !== sequence) {
          return;
        }
        if (arm(id, pageX, pageY, { x, y })) {
          armedRef.current = true;
        }
      });
    },
    [arm, dragLocked, editing, onDragActiveChange, onPressInWorkspace, onReorder]
  );

  const handleTilePressOut = useCallback(() => {
    pressSequenceRef.current += 1;
    if (editing) {
      releaseIfUnmoved();
      if (!armedRef.current) {
        onDragActiveChange?.(false);
      }
    }
    armedRef.current = false;
  }, [editing, onDragActiveChange, releaseIfUnmoved]);

  const getShift = useCallback(
    (index: number) => {
      if (dragIndex < 0 || targetIndex < 0 || index === dragIndex) {
        return { dx: 0, dy: 0 };
      }

      const order = workspaces.map((_, itemIndex) => itemIndex);
      const [moved] = order.splice(dragIndex, 1);
      if (moved === undefined) {
        return { dx: 0, dy: 0 };
      }
      order.splice(targetIndex, 0, moved);
      const nextIndex = order.indexOf(index);
      if (nextIndex === -1) {
        return { dx: 0, dy: 0 };
      }

      const fromRow = Math.floor(index / columns);
      const fromColumn = index % columns;
      const toRow = Math.floor(nextIndex / columns);
      const toColumn = nextIndex % columns;

      return {
        dx: (toColumn - fromColumn) * (tileWidth + GAP),
        dy: (toRow - fromRow) * (tileHeight + GAP),
      };
    },
    [columns, dragIndex, targetIndex, tileHeight, tileWidth, workspaces]
  );

  const rows = useMemo(() => {
    const chunked: WorkspaceTileItem[][] = [];
    for (let i = 0; i < workspaces.length; i += columns) {
      chunked.push(workspaces.slice(i, i + columns));
    }
    return chunked;
  }, [workspaces, columns]);

  if (workspaces.length === 0) {
    return null;
  }

  return (
    <View
      ref={containerRef}
      testID="workspace-grid"
      style={styles.container}
      onLayout={handleLayout}
      {...panHandlers}>
      {rows.map((row, rowIndex) => {
        const placeholders = columns - row.length;
        return (
          <View key={`row-${rowIndex}`} testID="workspace-grid-row" style={styles.row}>
            {row.map((workspace, columnIndex) => {
              const index = rowIndex * columns + columnIndex;
              const shift = getShift(index);
              return (
                <WorkspaceTile
                  key={workspace.id}
                  workspace={workspace}
                  editing={editing}
                  isDragging={dragId === workspace.id}
                  shiftX={shift.dx}
                  shiftY={shift.dy}
                  dragTranslation={dragTranslation}
                  shakeRotate={shakeRotate ?? null}
                  onPress={handleTilePress}
                  onLongPress={handleTileLongPress}
                  onPressIn={handleTilePressIn}
                  onPressOut={handleTilePressOut}
                />
              );
            })}
            {Array.from({ length: placeholders }).map((_, index) => (
              <View key={`spacer-${index}`} style={styles.spacer} />
            ))}
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: GAP,
    marginBottom: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  spacer: {
    flex: 1,
    minWidth: 0,
    minHeight: Grid.folderTileMinHeight,
  },
});
