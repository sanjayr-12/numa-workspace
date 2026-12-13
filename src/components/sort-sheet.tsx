import { memo, useCallback } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { SORT_OPTIONS, type SortOption, type SortOrder } from '@/constants/sort';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type SortSheetProps = {
  activeSort: SortOrder;
  onSelect: (sortOrder: SortOrder) => void;
  onClose: () => void;
  onArrange?: () => void;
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
        <ThemedText type="small" themeColor="textTertiary">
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

export function SortSheet({ activeSort, onSelect, onClose, onArrange }: SortSheetProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();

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
            <ThemedText type="small" themeColor="textTertiary" style={styles.heading}>
              {onArrange ? 'HOME' : 'SORT APPS'}
            </ThemedText>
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

          <View style={styles.list}>
            {onArrange ? (
              <Pressable
                onPress={() => {
                  onArrange();
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityLabel="Arrange home, drag workspaces and apps to rearrange"
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <View style={styles.rowText}>
                  <ThemedText type="default">Arrange home</ThemedText>
                  <ThemedText type="small" themeColor="textTertiary">
                    Drag workspaces and apps to rearrange
                  </ThemedText>
                </View>
              </Pressable>
            ) : null}

            {SORT_OPTIONS.map((option) => (
              <SortRow
                key={option.id}
                option={option}
                selected={option.id === activeSort}
                onSelect={onSelect}
              />
            ))}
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
  heading: {
    letterSpacing: 1,
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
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
