import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { cancelAnimation, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ArrangeAppRow } from '@/components/arrange-app-row';
import { APP_ROW_HEIGHT, type AppGridItem } from '@/components/app-grid';
import { useReorderState } from '@/hooks/use-reorder-state';
import { clampNumber, moveId } from '@/hooks/reorder-utils';
import { useTheme } from '@/hooks/use-theme';

type ArrangeAppListProps = {
  items: AppGridItem[];
  showIcons: boolean;
  onReorder: (orderedIds: string[]) => void;
  onDragActiveChange: (active: boolean) => void;
  shake: SharedValue<number>;
};

export const ArrangeAppList = memo(function ArrangeAppList({
  items,
  showIcons,
  onReorder,
  onDragActiveChange,
  shake,
}: ArrangeAppListProps) {
  const theme = useTheme();
  const ids = useMemo(() => items.map((item) => item.itemId), [items]);
  const count = items.length;
  const height = count * APP_ROW_HEIGHT;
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
        .enabled(count > 1)
        .minDistance(2)
        .onStart((event) => {
          const touchY = event.y - event.translationY;
          const index = clampNumber(Math.floor(touchY / APP_ROW_HEIGHT), 0, count - 1);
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
          scheduleOnRN(setActive, true);
        })
        .onUpdate((event) => {
          const id = activeId.value;
          if (!id) {
            return;
          }
          const maxDrag = (count - 1) * APP_ROW_HEIGHT - startY.value;
          const nextDrag = clampNumber(event.translationY, -startY.value, maxDrag);
          dragY.value = nextDrag;

          const target = clampNumber(
            Math.round((startY.value + nextDrag) / APP_ROW_HEIGHT),
            0,
            count - 1
          );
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
      commit,
      count,
      dragToken,
      dragX,
      dragY,
      initialOrder,
      order,
      setActive,
      settling,
      startX,
      startY,
      targetIndex,
    ]
  );

  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.container, { height }]}>
        {items.map((item, index) => (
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
        ))}
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    width: '100%',
  },
});
