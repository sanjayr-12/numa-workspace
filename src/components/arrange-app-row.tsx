import { Image } from 'expo-image';
import { memo, useEffect } from 'react';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { APP_ROW_HEIGHT, type AppGridItem } from '@/components/app-grid';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { useIconUri } from '@/hooks/use-icon';
import { useTheme } from '@/hooks/use-theme';

const SPRING = { damping: 24, stiffness: 300, mass: 0.55 };

function syncInactiveRowPosition(
  activeId: SharedValue<string | null>,
  translateY: SharedValue<number>,
  itemId: string,
  index: number,
  rowHeight: number
) {
  'worklet';
  if (activeId.value !== itemId) {
    translateY.value = index * rowHeight;
  }
}

type ArrangeAppRowProps = {
  item: AppGridItem;
  index: number;
  showIcons: boolean;
  order: SharedValue<string[]>;
  activeId: SharedValue<string | null>;
  startY: SharedValue<number>;
  dragY: SharedValue<number>;
  shake: SharedValue<number>;
  activeBackground: string;
};

export const ArrangeAppRow = memo(function ArrangeAppRow({
  item,
  index,
  showIcons,
  order,
  activeId,
  startY,
  dragY,
  shake,
  activeBackground,
}: ArrangeAppRowProps) {
  const theme = useTheme();
  const icon = useIconUri(showIcons ? item.packageName : null);
  const translateY = useSharedValue(index * APP_ROW_HEIGHT);

  useEffect(() => {
    scheduleOnUI(syncInactiveRowPosition, activeId, translateY, item.itemId, index, APP_ROW_HEIGHT);
  }, [activeId, index, item.itemId, translateY]);

  useAnimatedReaction(
    () => order.value.indexOf(item.itemId),
    (next, previous) => {
      if (next < 0) {
        return;
      }
      const target = next * APP_ROW_HEIGHT;
      if (activeId.value === item.itemId) {
        translateY.value = target;
        return;
      }
      if (previous !== next) {
        translateY.value = withSpring(target, SPRING);
      }
    }
  );

  const positionStyle = useAnimatedStyle(() => {
    const active = activeId.value === item.itemId;
    return {
      transform: [{ translateY: active ? startY.value + dragY.value : translateY.value }],
      zIndex: active ? 100 : 0,
      elevation: active ? 6 : 0,
      backgroundColor: active ? activeBackground : 'transparent',
    };
  });

  const rotationStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: activeId.value === item.itemId ? '0deg' : `${shake.value * 0.7}deg` }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.row, positionStyle]}>
      <Animated.View style={[styles.content, rotationStyle]}>
        {showIcons ? (
          icon ? (
            <Image
              source={{ uri: icon }}
              style={[styles.icon, item.unavailable && styles.unavailable]}
              contentFit="contain"
              cachePolicy="memory"
              transition={0}
              recyclingKey={item.itemId}
            />
          ) : (
            <View style={styles.iconPlaceholder} />
          )
        ) : null}

        {item.label ? (
          <ThemedText
            type="default"
            themeColor={item.unavailable ? 'textTertiary' : 'text'}
            numberOfLines={1}
            style={styles.label}>
            {item.label}
          </ThemedText>
        ) : (
          <View style={[styles.skeleton, { backgroundColor: theme.backgroundElement }]} />
        )}
      </Animated.View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    left: -Spacing.two,
    right: -Spacing.two,
    height: APP_ROW_HEIGHT,
    paddingHorizontal: Spacing.two,
    borderRadius: Radii.medium,
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  icon: {
    width: Grid.listIconSize,
    height: Grid.listIconSize,
    borderRadius: Radii.small,
  },
  iconPlaceholder: {
    width: Grid.listIconSize,
    height: Grid.listIconSize,
  },
  unavailable: {
    opacity: 0.3,
  },
  label: {
    flex: 1,
  },
  skeleton: {
    width: Grid.skeletonLabelWidth,
    height: Grid.skeletonLabelHeight,
    borderRadius: Radii.small,
  },
});
