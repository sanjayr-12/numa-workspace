import { memo, useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Radii, Spacing } from '@/constants/theme';
import type { WorkspaceIconId } from '@/constants/workspace-icons';
import { useTheme } from '@/hooks/use-theme';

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
};

type WorkspaceTileProps = {
  workspace: WorkspaceTileItem;
  onPress: (id: string) => void;
  onLongPress: (id: string) => void;
};

const WorkspaceTile = memo(function WorkspaceTile({
  workspace,
  onPress,
  onLongPress,
}: WorkspaceTileProps) {
  const theme = useTheme();
  const countLabel = workspace.appCount === 1 ? '1 app' : `${workspace.appCount} apps`;

  const handlePress = useCallback(() => {
    onPress(workspace.id);
  }, [onPress, workspace.id]);

  const handleLongPress = useCallback(() => {
    onLongPress(workspace.id);
  }, [onLongPress, workspace.id]);

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${workspace.name} workspace, ${countLabel}`}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: theme.backgroundElement,
          borderColor: theme.border,
        },
        pressed && styles.pressed,
      ]}>
      <WorkspaceIcon icon={workspace.icon} size={Grid.folderIconSize} />
      <View style={styles.meta}>
        <ThemedText type="small" numberOfLines={1}>
          {workspace.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textTertiary" numberOfLines={1} style={styles.count}>
          {countLabel}
        </ThemedText>
      </View>
    </Pressable>
  );
});

export const WorkspaceGrid = memo(function WorkspaceGrid({
  workspaces,
  onPressWorkspace,
  onLongPressWorkspace,
}: WorkspaceGridProps) {
  const columns = workspaces.length > 4 ? 3 : 2;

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
    <View style={styles.container}>
      {rows.map((row, rowIndex) => {
        const placeholders = columns - row.length;
        return (
          <View key={`row-${rowIndex}`} style={styles.row}>
            {row.map((workspace) => (
              <WorkspaceTile
                key={workspace.id}
                workspace={workspace}
                onPress={onPressWorkspace}
                onLongPress={onLongPressWorkspace}
              />
            ))}
            {Array.from({ length: placeholders }).map((_, idx) => (
              <View key={`spacer-${idx}`} style={[styles.tile, styles.spacer]} />
            ))}
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  tile: {
    flex: 1,
    // Keep flex items equal width even when labels differ in length or trailing spacers sit empty.
    minWidth: 0,
    minHeight: Grid.folderTileMinHeight,
    borderRadius: Radii.medium,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  meta: {
    gap: Spacing.half,
  },
  count: {
    opacity: 0.85,
  },
  spacer: {
    borderColor: 'transparent',
  },
  pressed: {
    opacity: 0.55,
  },
});
