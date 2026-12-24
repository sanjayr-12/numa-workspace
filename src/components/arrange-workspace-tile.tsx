import { memo, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';

import { WorkspaceTileVisual } from '@/components/workspace-tile';
import type { WorkspaceTileItem } from '@/components/workspace-grid';

const SPRING = { damping: 24, stiffness: 300, mass: 0.55 };

function syncInactiveTilePosition(
  activeId: SharedValue<string | null>,
  translateX: SharedValue<number>,
  translateY: SharedValue<number>,
  workspaceId: string,
  index: number,
  columns: number,
  tileWidth: number,
  tileHeight: number,
  gap: number
) {
  'worklet';
  if (activeId.value === workspaceId) {
    return;
  }
  translateX.value = (index % columns) * (tileWidth + gap);
  translateY.value = Math.floor(index / columns) * (tileHeight + gap);
}

type ArrangeWorkspaceTileProps = {
  workspace: WorkspaceTileItem;
  index: number;
  columns: number;
  tileWidth: number;
  tileHeight: number;
  gap: number;
  order: SharedValue<string[]>;
  activeId: SharedValue<string | null>;
  startX: SharedValue<number>;
  startY: SharedValue<number>;
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
  shake: SharedValue<number>;
};

export const ArrangeWorkspaceTile = memo(function ArrangeWorkspaceTile({
  workspace,
  index,
  columns,
  tileWidth,
  tileHeight,
  gap,
  order,
  activeId,
  startX,
  startY,
  dragX,
  dragY,
  shake,
}: ArrangeWorkspaceTileProps) {
  const translateX = useSharedValue((index % columns) * (tileWidth + gap));
  const translateY = useSharedValue(Math.floor(index / columns) * (tileHeight + gap));

  useEffect(() => {
    scheduleOnUI(
      syncInactiveTilePosition,
      activeId,
      translateX,
      translateY,
      workspace.id,
      index,
      columns,
      tileWidth,
      tileHeight,
      gap
    );
  }, [activeId, columns, gap, index, tileHeight, tileWidth, translateX, translateY, workspace.id]);

  useAnimatedReaction(
    () => order.value.indexOf(workspace.id),
    (next, previous) => {
      if (next < 0) {
        return;
      }
      const targetX = (next % columns) * (tileWidth + gap);
      const targetY = Math.floor(next / columns) * (tileHeight + gap);
      if (activeId.value === workspace.id) {
        translateX.value = targetX;
        translateY.value = targetY;
        return;
      }
      if (previous !== next) {
        translateX.value = withSpring(targetX, SPRING);
        translateY.value = withSpring(targetY, SPRING);
      }
    }
  );

  const positionStyle = useAnimatedStyle(() => {
    const active = activeId.value === workspace.id;
    return {
      transform: [
        { translateX: active ? startX.value + dragX.value : translateX.value },
        { translateY: active ? startY.value + dragY.value : translateY.value },
      ],
      zIndex: active ? 100 : 0,
      elevation: active ? 6 : 0,
    };
  });

  const rotationStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: activeId.value === workspace.id ? '0deg' : `${shake.value * 0.7}deg` }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.wrapper, { width: tileWidth, height: tileHeight }, positionStyle]}>
      <Animated.View style={[styles.rotation, rotationStyle]}>
        <WorkspaceTileVisual workspace={workspace} />
      </Animated.View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  rotation: {
    flex: 1,
  },
});
