import { Image } from 'expo-image';
import { memo, type ReactElement } from 'react';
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
  showIcons: boolean;
  onPressItem: (item: AppGridItem) => void;
  onLongPressItem: (item: AppGridItem) => void;
  emptyMessage: string;
  onPressEmpty: () => void;
  /** Rendered after the last row — used to reveal the all-apps gate by scrolling. */
  footer?: ReactElement;
};

type ItemProps = {
  item: AppGridItem;
  showIcons: boolean;
  onPress: (item: AppGridItem) => void;
  onLongPress: (item: AppGridItem) => void;
};

/**
 * A name is enough to recognise an app. Icons are opt-in because loading them costs a native
 * round trip per package and a colourful grid works against the point of the launcher.
 */
const AppRow = memo(function AppRow({ item, showIcons, onPress, onLongPress }: ItemProps) {
  const icon = useIconUri(showIcons ? item.packageName : null);

  return (
    <Pressable
      onPress={() => onPress(item)}
      onLongPress={() => onLongPress(item)}
      accessibilityRole="button"
      accessibilityLabel={`${item.label}${item.unavailable ? ', unavailable' : ''}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {showIcons ? (
        icon ? (
          <Image
            source={{ uri: icon }}
            style={[styles.icon, item.unavailable && styles.unavailable]}
            contentFit="contain"
            cachePolicy="memory-disk"
            transition={0}
            recyclingKey={item.packageName}
          />
        ) : (
          <View style={styles.iconPlaceholder} />
        )
      ) : null}

      <ThemedText
        type="default"
        themeColor={item.unavailable ? 'textTertiary' : 'text'}
        numberOfLines={1}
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
  showIcons,
  onPressItem,
  onLongPressItem,
  emptyMessage,
  onPressEmpty,
  footer,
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
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      initialNumToRender={16}
      maxToRenderPerBatch={16}
      windowSize={5}
      renderItem={({ item }) => (
        <AppRow
          item={item}
          showIcons={showIcons}
          onPress={onPressItem}
          onLongPress={onLongPressItem}
        />
      )}
      ListFooterComponent={footer}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
    paddingTop: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 56,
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
    flexShrink: 1,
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
