import { Image } from 'expo-image';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Grid, Radii, Spacing } from '@/constants/theme';

export type AppGridItem = {
  packageName: string;
  label: string;
  icon?: string;
  unavailable?: boolean;
};

type AppGridProps = {
  items: AppGridItem[];
  onPressItem: (item: AppGridItem) => void;
  onLongPressItem: (item: AppGridItem) => void;
  emptyMessage: string;
  onPressEmpty: () => void;
};

export function AppGrid({
  items,
  onPressItem,
  onLongPressItem,
  emptyMessage,
  onPressEmpty,
}: AppGridProps) {
  if (items.length === 0) {
    return (
      <Pressable
        onPress={onPressEmpty}
        accessibilityRole="button"
        accessibilityLabel={emptyMessage}
        style={({ pressed }) => [styles.empty, pressed && styles.pressed]}>
        <ThemedText type="small" themeColor="textTertiary">
          {emptyMessage}
        </ThemedText>
      </Pressable>
    );
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.packageName}
      numColumns={Grid.columns}
      contentContainerStyle={styles.content}
      columnWrapperStyle={styles.row}
      showsVerticalScrollIndicator={false}
      renderItem={({ item }) => (
        <Pressable
          onPress={() => onPressItem(item)}
          onLongPress={() => onLongPressItem(item)}
          accessibilityRole="button"
          accessibilityLabel={`${item.label}${item.unavailable ? ', unavailable' : ''}`}
          style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
          <View style={styles.iconFrame}>
            {item.icon ? (
              <Image
                source={{ uri: item.icon }}
                style={[styles.icon, item.unavailable && styles.unavailableIcon]}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
            ) : (
              <View style={styles.iconPlaceholder} />
            )}
          </View>
          <ThemedText
            type="small"
            themeColor={item.unavailable ? 'textTertiary' : 'textSecondary'}
            numberOfLines={Grid.tileLabelLines}
            style={styles.label}>
            {item.label}
          </ThemedText>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
    gap: Spacing.four,
  },
  row: {
    justifyContent: 'flex-start',
    gap: Spacing.two,
  },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    minHeight: 96,
  },
  iconFrame: {
    width: Grid.iconSize,
    height: Grid.iconSize,
    borderRadius: Radii.large,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    width: Grid.iconSize,
    height: Grid.iconSize,
    borderRadius: Radii.medium,
  },
  unavailableIcon: {
    opacity: 0.3,
  },
  iconPlaceholder: {
    width: Grid.iconSize,
    height: Grid.iconSize,
    borderRadius: Radii.medium,
    backgroundColor: 'transparent',
  },
  label: {
    textAlign: 'center',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.five,
  },
  pressed: {
    opacity: 0.55,
  },
});
