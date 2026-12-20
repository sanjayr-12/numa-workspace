import { Image } from 'expo-image';
import { memo, useCallback } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { UI_ICONS } from '@/constants/ui-icons';
import type { WorkspaceIconId } from '@/constants/workspace-icons';
import { useTheme } from '@/hooks/use-theme';

export type WorkspacePickerItem = {
  id: string;
  name: string;
  icon: WorkspaceIconId;
  appCount: number;
  added: boolean;
};

type WorkspacePickerRowProps = {
  workspace: WorkspacePickerItem;
  appLabel: string;
  onPress: (workspaceId: string) => void;
  divider: boolean;
};

const WorkspacePickerRow = memo(function WorkspacePickerRow({
  workspace,
  appLabel,
  onPress,
  divider,
}: WorkspacePickerRowProps) {
  const theme = useTheme();
  const countLabel = workspace.appCount === 1 ? '1 app' : `${workspace.appCount} apps`;

  const handlePress = useCallback(() => {
    onPress(workspace.id);
  }, [onPress, workspace.id]);

  return (
    <Pressable
      onPress={workspace.added ? undefined : handlePress}
      disabled={workspace.added}
      accessibilityRole="button"
      accessibilityLabel={
        workspace.added
          ? `${workspace.name}, already contains ${appLabel}`
          : `Add ${appLabel} to ${workspace.name}`
      }
      accessibilityState={{ disabled: workspace.added }}
      style={({ pressed }) => [
        styles.row,
        divider && styles.divider,
        divider && { borderBottomColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <WorkspaceIcon icon={workspace.icon} size={Grid.pickerIconSize} />
      <View style={styles.rowText}>
        <ThemedText type="default" numberOfLines={1}>
          {workspace.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {countLabel}
        </ThemedText>
      </View>
      <View style={styles.trailing}>
        <ThemedText type="small" themeColor={workspace.added ? 'textSecondary' : 'text'}>
          {workspace.added ? 'Added' : 'Add'}
        </ThemedText>
        <Image
          source={workspace.added ? UI_ICONS.check : UI_ICONS.plus}
          style={styles.icon}
          tintColor={workspace.added ? theme.accent : theme.textSecondary}
          contentFit="contain"
          transition={0}
        />
      </View>
    </Pressable>
  );
});

type WorkspacePickerSheetProps = {
  appLabel: string;
  workspaces: readonly WorkspacePickerItem[];
  onSelect: (workspaceId: string) => void;
  onCreateWorkspace?: () => void;
  onClose: () => void;
};

export function WorkspacePickerSheet({
  appLabel,
  workspaces,
  onSelect,
  onCreateWorkspace,
  onClose,
}: WorkspacePickerSheetProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.scrim }]}
        onPress={onClose}
        accessibilityLabel="Close workspace picker">
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: theme.backgroundElement,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}
          // Swallow taps inside the sheet so interacting with a workspace does not dismiss it.
          onPress={() => {}}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <ThemedText type="section">ADD TO WORKSPACE</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {appLabel}
              </ThemedText>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close workspace picker"
              hitSlop={Spacing.two}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}>
              <ThemedText type="small" themeColor="textSecondary">
                Close
              </ThemedText>
            </Pressable>
          </View>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}>
            {workspaces.length === 0 ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
                No workspaces yet.
              </ThemedText>
            ) : (
              workspaces.map((workspace, index) => (
                <WorkspacePickerRow
                  key={workspace.id}
                  workspace={workspace}
                  appLabel={appLabel}
                  onPress={onSelect}
                  divider={index < workspaces.length - 1}
                />
              ))
            )}

            {onCreateWorkspace ? (
              <Pressable
                onPress={onCreateWorkspace}
                accessibilityRole="button"
                accessibilityLabel={`Create a new workspace for ${appLabel}`}
                style={({ pressed }) => [styles.newRow, pressed && styles.pressed]}>
                <Image
                  source={UI_ICONS.plus}
                  style={styles.icon}
                  tintColor={theme.textSecondary}
                  contentFit="contain"
                  transition={0}
                />
                <ThemedText type="default" style={styles.newLabel}>
                  New workspace
                </ThemedText>
              </Pressable>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radii.large,
    borderTopRightRadius: Radii.large,
    paddingTop: Spacing.three,
    maxHeight: '72%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
  },
  headerText: {
    flex: 1,
    gap: Spacing.half,
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingHorizontal: Spacing.four,
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: Spacing.half,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  icon: {
    width: Grid.pickerIconSize,
    height: Grid.pickerIconSize,
  },
  empty: {
    paddingVertical: Spacing.three,
  },
  newRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  newLabel: {
    flex: 1,
  },
  pressed: {
    opacity: 0.55,
  },
});
