import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS, withTiming, type SharedValue } from 'react-native-reanimated';

import { ArrangeWorkspaceTile } from '@/components/arrange-workspace-tile';
import type { WorkspaceTileItem } from '@/components/workspace-grid';
import { Spacing } from '@/constants/theme';
import { useReorderState } from '@/hooks/use-reorder-state';
import { clampNumber, moveId } from '@/hooks/reorder-utils';

const GAP = Spacing.two;

type ArrangeWorkspaceGridProps = {
  workspaces: WorkspaceTileItem[];
  size: { width: number; height: number } | null;
  onReorder: (orderedIds: string[]) => void;
  onDragActiveChange: (active: boolean) => void;
  shake: SharedValue<number>;
};

export const ArrangeWorkspaceGrid = memo(function ArrangeWorkspaceGrid({
  workspaces,
  size,
  onReorder,
  onDragActiveChange,
  shake,
}: ArrangeWorkspaceGridProps) {
  const ids = useMemo(() => workspaces.map((workspace) => workspace.id), [workspaces]);
  const count = workspaces.length;
  const columns = count > 4 ? 3 : 2;
  const rowCount = Math.ceil(count / columns);
  const width = size?.width ?? 0;
  const height = size?.height ?? 0;
  const tileWidth = width > 0 ? (width - GAP * (columns - 1)) / columns : 0;
  const tileHeight = height > 0 && rowCount > 0 ? (height - GAP * (rowCount - 1)) / rowCount : 0;

  const {
    order,
    activeId,
    startX,
    startY,
    dragX,
    dragY,
    targetIndex,
    settling,
    commit,
    setActive,
  } = useReorderState(ids, onReorder, onDragActiveChange);

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(count > 1 && tileWidth > 0 && tileHeight > 0)
        .minDistance(2)
        .onBegin((event) => {
          const column = clampNumber(Math.floor(event.x / (tileWidth + GAP)), 0, columns - 1);
          const row = clampNumber(Math.floor(event.y / (tileHeight + GAP)), 0, rowCount - 1);
          const index = row * columns + column;
          if (index >= count) {
            return;
          }
          const id = order.value[index];
          if (!id) {
            return;
          }
          activeId.value = id;
          startX.value = column * (tileWidth + GAP);
          startY.value = row * (tileHeight + GAP);
          dragX.value = 0;
          dragY.value = 0;
          targetIndex.value = index;
          settling.value = false;
          runOnJS(setActive)(true);
        })
        .onUpdate((event) => {
          const id = activeId.value;
          if (!id) {
            return;
          }
          const maxX = width - tileWidth - startX.value;
          const maxY = height - tileHeight - startY.value;
          dragX.value = clampNumber(event.translationX, -startX.value, maxX);
          dragY.value = clampNumber(event.translationY, -startY.value, maxY);

          const column = clampNumber(Math.floor(event.x / (tileWidth + GAP)), 0, columns - 1);
          const row = clampNumber(Math.floor(event.y / (tileHeight + GAP)), 0, rowCount - 1);
          const target = clampNumber(row * columns + column, 0, count - 1);
          if (target !== targetIndex.value) {
            targetIndex.value = target;
            order.value = moveId(order.value, id, target);
          }
        })
        .onEnd(() => {
          const id = activeId.value;
          if (!id) {
            return;
          }
          settling.value = true;
          const target = order.value.indexOf(id);
          const targetX = (target % columns) * (tileWidth + GAP);
          const targetY = Math.floor(target / columns) * (tileHeight + GAP);
          dragX.value = withTiming(targetX - startX.value, { duration: 160 });
          dragY.value = withTiming(targetY - startY.value, { duration: 160 }, (finished) => {
            if (finished) {
              runOnJS(commit)(order.value);
            }
            activeId.value = null;
            dragX.value = 0;
            dragY.value = 0;
            settling.value = false;
            runOnJS(setActive)(false);
          });
        })
        .onFinalize(() => {
          if (activeId.value !== null && !settling.value) {
            activeId.value = null;
            dragX.value = 0;
            dragY.value = 0;
            runOnJS(setActive)(false);
          }
        }),
    [
      activeId,
      columns,
      commit,
      count,
      dragX,
      dragY,
      height,
      order,
      rowCount,
      setActive,
      settling,
      startX,
      startY,
      targetIndex,
      tileHeight,
      tileWidth,
      width,
    ]
  );

  if (!size || count === 0) {
    return null;
  }

  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.container, { width, height }]}>
        {workspaces.map((workspace, index) => (
          <ArrangeWorkspaceTile
            key={workspace.id}
            workspace={workspace}
            index={index}
            columns={columns}
            tileWidth={tileWidth}
            tileHeight={tileHeight}
            gap={GAP}
            order={order}
            activeId={activeId}
            startX={startX}
            startY={startY}
            dragX={dragX}
            dragY={dragY}
            shake={shake}
          />
        ))}
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    marginBottom: Spacing.three,
  },
});
