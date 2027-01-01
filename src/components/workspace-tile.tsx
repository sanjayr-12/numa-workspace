import { memo, useCallback } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { WorkspaceTileItem } from './workspace-grid';

type WorkspaceTileVisualProps = {
  workspace: WorkspaceTileItem;
  style?: StyleProp<ViewStyle>;
};

export function WorkspaceTileVisual({ workspace, style }: WorkspaceTileVisualProps) {
  const theme = useTheme();
  const countLabel = workspace.appCount === 1 ? '1 app' : `${workspace.appCount} apps`;

  return (
    <View
      style={[
        styles.tile,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: theme.border,
        },
        style,
      ]}>
      <View style={[styles.icon, { backgroundColor: theme.backgroundSelected }]}>
        <WorkspaceIcon accent icon={workspace.icon} size={Grid.folderIconSize} />
      </View>
      <View style={styles.meta}>
        <ThemedText type="small" numberOfLines={1}>
          {workspace.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textTertiary" numberOfLines={1} style={styles.count}>
          {countLabel}
        </ThemedText>
      </View>
    </View>
  );
}

type WorkspaceTileProps = {
  workspace: WorkspaceTileItem;
  editing: boolean;
  isDragging: boolean;
  shiftX: number;
  shiftY: number;
  dragTranslation: Animated.ValueXY | null;
  shakeRotate: Animated.AnimatedInterpolation<string | number> | null;
  onPress: (id: string) => void;
  onLongPress: (id: string) => void;
  onPressIn: (id: string, event: GestureResponderEvent) => void;
  onPressOut: (id: string) => void;
};

export const WorkspaceTile = memo(function WorkspaceTile({
  workspace,
  editing,
  isDragging,
  shiftX,
  shiftY,
  dragTranslation,
  shakeRotate,
  onPress,
  onLongPress,
  onPressIn,
  onPressOut,
}: WorkspaceTileProps) {
  const countLabel = workspace.appCount === 1 ? '1 app' : `${workspace.appCount} apps`;

  const handlePress = useCallback(() => {
    onPress(workspace.id);
  }, [onPress, workspace.id]);

  const handleLongPress = useCallback(() => {
    onLongPress(workspace.id);
  }, [onLongPress, workspace.id]);

  const handlePressIn = useCallback(
    (event: GestureResponderEvent) => {
      onPressIn(workspace.id, event);
    },
    [onPressIn, workspace.id]
  );

  const handlePressOut = useCallback(() => {
    onPressOut(workspace.id);
  }, [onPressOut, workspace.id]);

  const transform =
    isDragging && dragTranslation
      ? dragTranslation.getTranslateTransform()
      : [
          ...(shiftX !== 0 || shiftY !== 0 ? [{ translateX: shiftX }, { translateY: shiftY }] : []),
          ...(shakeRotate ? [{ rotate: shakeRotate }] : []),
        ];

  return (
    <Animated.View
      style={[
        styles.wrapper,
        isDragging && styles.dragging,
        transform.length > 0 && { transform },
      ]}>
      <Pressable
        onPress={editing ? undefined : handlePress}
        onLongPress={editing ? undefined : handleLongPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        accessibilityRole="button"
        accessibilityLabel={`${workspace.name} workspace, ${countLabel}`}
        accessibilityHint={editing ? 'Drag to rearrange' : undefined}
        style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}>
        <WorkspaceTileVisual workspace={workspace} />
      </Pressable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    minWidth: 0,
    minHeight: Grid.folderTileMinHeight,
  },
  dragging: {
    zIndex: 100,
    elevation: 6,
  },
  pressable: {
    flex: 1,
  },
  icon: { alignSelf: 'flex-start', padding: Spacing.two, borderRadius: Radii.medium },
  tile: {
    flex: 1,
    minHeight: Grid.folderTileMinHeight,
    borderRadius: Radii.panel,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  meta: {
    gap: Spacing.half,
  },
  count: {
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.55,
  },
});
