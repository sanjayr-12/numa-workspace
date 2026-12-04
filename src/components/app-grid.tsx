import { Image } from 'expo-image';
import { memo } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { useIconUri } from '@/features/apps/use-icon';

export type AppGridItem = {
  packageName: string;
  label: string;
  unavailable?: boolean;
};

type AppGridProps = {
  items: AppGridItem[];
  onPressItem: (item: AppGridItem) => void;
  onLongPressItem: (item: AppGridItem) => void;
  emptyMessage: string;
  onPressEmpty: () => void;
};

type TileProps = {
  item: AppGridItem;
  onPress: (item: AppGridItem) => void;
  onLongPress: (item: AppGridItem) => void;
};

const Tile = memo(function Tile({ item, onPress, onLongPress }: TileProps) {
  const icon = useIconUri(item.packageName);

  return (
    <Pressable
      onPress={() => onPress(item)}
      onLongPress={() => onLongPress(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.label}${item.unavailable ? ', unavailable' : ''}`}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <View style={styles.iconFrame}>
        {icon ? (
          <Image
            source={{ uri: icon }}
            style={[styles.icon, item.unavailable && styles.unavailableIcon]}
            contentFit="contain"
            cachePolicy="memory-disk"
            transition={0}
            recyclingKey={item.packageName}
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
  );
});

function keyExtractor(item: AppGridItem): string {
  return item.packageName;
}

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
      keyExtractor={keyExtractor}
      numColumns={Grid.columns}
      contentContainerStyle={styles.content}
      columnWrapperStyle={styles.row}
      showsVerticalScrollIndicator={false}
      removeClippedSubviews
      initialNumToRender={16}
      maxToRenderPerBatch={16}
      windowSize={5}
      renderItem={({ item }) => (
        <Tile item={item} onPress={onPressItem} onLongPress={onLongPressItem} />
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
