import { memo, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { cancelAnimation, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ArrangeWorkspaceTile } from '@/components/arrange-workspace-tile';
import type { WorkspaceTileItem } from '@/components/workspace-grid';
import { Grid, MaxContentWidth, Spacing } from '@/constants/theme';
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
  const { width: windowWidth } = useWindowDimensions();
  const ids = useMemo(() => workspaces.map((workspace) => workspace.id), [workspaces]);
  const count = workspaces.length;
  const columns = count > 4 ? 3 : 2;
  const rowCount = Math.ceil(count / columns);
  const measuredSize = size && size.width > 0 && size.height > 0 ? size : null;
  const fallbackWidth = Math.max(0, Math.min(windowWidth, MaxContentWidth) - Spacing.four * 2);
  const fallbackHeight =
    rowCount > 0 ? rowCount * Grid.folderTileMinHeight + GAP * (rowCount - 1) : 0;
  const width = measuredSize?.width ?? fallbackWidth;
  const height = measuredSize?.height ?? fallbackHeight;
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
    dragToken,
    initialOrder,
    commit,
    setActive,
  } = useReorderState(ids, onReorder, onDragActiveChange);

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(count > 1 && tileWidth > 0 && tileHeight > 0)
        .minDistance(2)
        .onStart((event) => {
          const touchX = event.x - event.translationX;
          const touchY = event.y - event.translationY;
          const column = clampNumber(Math.floor(touchX / (tileWidth + GAP)), 0, columns - 1);
          const row = clampNumber(Math.floor(touchY / (tileHeight + GAP)), 0, rowCount - 1);
          const index = row * columns + column;
          if (index >= count) {
            return;
          }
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
          startX.value = column * (tileWidth + GAP);
          startY.value = row * (tileHeight + GAP);
          dragX.value = 0;
          dragY.value = 0;
          targetIndex.value = index;
          settling.value = false;
          scheduleOnRN(setActive, true);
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
          const token = dragToken.value;
          settling.value = true;
          const target = order.value.indexOf(id);
          const targetX = (target % columns) * (tileWidth + GAP);
          const targetY = Math.floor(target / columns) * (tileHeight + GAP);
          cancelAnimation(dragX);
          cancelAnimation(dragY);
          dragX.value = withTiming(targetX - startX.value, { duration: 160 });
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
            scheduleOnRN(commit, order.value.slice());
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
        }),
    [
      activeId,
      columns,
      commit,
      count,
      dragToken,
      dragX,
      dragY,
      height,
      initialOrder,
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

  if (count === 0 || width <= 0 || height <= 0) {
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
