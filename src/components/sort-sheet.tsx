import { memo, useCallback, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import {
  SORT_OPTIONS,
  WORKSPACE_SORT_OPTIONS,
  type SortOption,
  type SortOrder,
} from '@/constants/sort';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type WorkspaceSort = {
  activeSort: SortOrder;
  onSelect: (sortOrder: SortOrder) => void;
};

type SortSheetProps = {
  activeSort: SortOrder;
  onSelect: (sortOrder: SortOrder) => void;
  workspaceSort?: WorkspaceSort;
  onClose: () => void;
  onArrange?: () => void;
  sheetTitle?: string;
  arrangeLabel?: string;
  arrangeDescription?: string;
};

type SortRowProps = {
  option: SortOption;
  selected: boolean;
  onSelect: (sortOrder: SortOrder) => void;
};

const SortRow = memo(function SortRow({ option, selected, onSelect }: SortRowProps) {
  const handlePress = useCallback(() => {
    onSelect(option.id);
  }, [onSelect, option.id]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`${option.label}, ${option.description}`}
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowText}>
        <ThemedText type="default">{option.label}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {option.description}
        </ThemedText>
      </View>
      {selected ? (
        <ThemedText type="small" themeColor="textSecondary">
          Active
        </ThemedText>
      ) : null}
    </Pressable>
  );
});

export function SortSheet({
  activeSort,
  onSelect,
  workspaceSort,
  onClose,
  onArrange,
  sheetTitle,
  arrangeLabel = 'Arrange home',
  arrangeDescription = 'Drag workspaces and apps to rearrange',
}: SortSheetProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const [activeTab, setActiveTab] = useState<'apps' | 'workspaces'>('apps');
  const showWorkspaceTab = workspaceSort != null;
  const tab = showWorkspaceTab ? activeTab : 'apps';
  const options = tab === 'workspaces' ? WORKSPACE_SORT_OPTIONS : SORT_OPTIONS;
  const currentSort = tab === 'workspaces' && workspaceSort ? workspaceSort.activeSort : activeSort;
  const handleSelect = tab === 'workspaces' && workspaceSort ? workspaceSort.onSelect : onSelect;
  const resolvedSheetTitle = sheetTitle ?? (onArrange ? 'HOME' : 'SORT APPS');

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.scrim }]}
        onPress={onClose}
        accessibilityLabel="Close sort options">
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: theme.backgroundElement,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}
          // Swallow taps inside the sheet so interacting with options does not dismiss it.
          onPress={() => {}}>
          <View style={styles.header}>
            <ThemedText type="section">{resolvedSheetTitle}</ThemedText>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={Spacing.two}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}>
              <ThemedText type="small" themeColor="textSecondary">
                Close
              </ThemedText>
            </Pressable>
          </View>

          {showWorkspaceTab ? (
            <View style={styles.tabs}>
              <Pressable
                onPress={() => setActiveTab('apps')}
                accessibilityRole="button"
                accessibilityLabel="Sort Home apps"
                accessibilityState={{ selected: tab === 'apps' }}
                style={({ pressed }) => [
                  styles.tab,
                  { borderBottomColor: tab === 'apps' ? theme.accent : theme.border },
                  pressed && styles.pressed,
                ]}>
                <ThemedText
                  type={tab === 'apps' ? 'smallBold' : 'small'}
                  themeColor={tab === 'apps' ? 'text' : 'textSecondary'}>
                  Apps
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={() => setActiveTab('workspaces')}
                accessibilityRole="button"
                accessibilityLabel="Sort Home workspaces"
                accessibilityState={{ selected: tab === 'workspaces' }}
                style={({ pressed }) => [
                  styles.tab,
                  { borderBottomColor: tab === 'workspaces' ? theme.accent : theme.border },
                  pressed && styles.pressed,
                ]}>
                <ThemedText
                  type={tab === 'workspaces' ? 'smallBold' : 'small'}
                  themeColor={tab === 'workspaces' ? 'text' : 'textSecondary'}>
                  Workspaces
                </ThemedText>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.list}>
            {options.map((option) => (
              <SortRow
                key={option.id}
                option={option}
                selected={option.id === currentSort}
                onSelect={handleSelect}
              />
            ))}

            {onArrange ? (
              <Pressable
                onPress={() => {
                  onArrange();
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityLabel={`${arrangeLabel}, ${arrangeDescription.toLowerCase()}`}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <View style={styles.rowText}>
                  <ThemedText type="default">{arrangeLabel}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {arrangeDescription}
                  </ThemedText>
                </View>
              </Pressable>
            ) : null}
          </View>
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.one,
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.four,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
  },
  list: {
    paddingHorizontal: Spacing.four,
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  rowText: {
    flex: 1,
    gap: Spacing.half,
  },
  pressed: {
    opacity: 0.55,
  },
});
