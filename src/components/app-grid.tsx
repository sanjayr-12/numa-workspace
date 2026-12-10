import { Image } from 'expo-image';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import {
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewInstance,
} from 'react-native';

import { Scrollbar, useScrollbar } from '@/components/scrollbar';
import { ThemedText } from '@/components/themed-text';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { UI_ICONS } from '@/constants/ui-icons';
import { useIconUri } from '@/features/apps/use-icon';
import { useDragReorder } from '@/hooks/use-drag-reorder';
import { usePagination } from '@/hooks/use-pagination';
import { useSwipeUp } from '@/hooks/use-swipe-up';
import { useTheme } from '@/hooks/use-theme';

export const APP_ROW_HEIGHT = 56;

export type AppGridItem = {
  packageName: string;
  /** `null` until the installed-app list resolves. The row shows a skeleton bar, because the raw
   *  package name used to flash before the real label arrived. */
  label: string | null;
  unavailable?: boolean;
};

type AppGridProps = {
  items: AppGridItem[];
  showIcons: boolean;
  onPressItem: (item: AppGridItem) => void;
  onLongPressItem: (item: AppGridItem) => void;
  onReorder?: (orderedPackages: string[]) => void;
  onDragStart?: () => void;
  activeMenuPackage?: string | null;
  onPressMenu?: (item: AppGridItem) => void;
  emptyMessage: string;
  onPressEmpty: () => void;
  onSwipeUp?: () => void;
  paginationKey?: string;
  header?: ReactElement;
  footer?: ReactElement;
};

type AppRowProps = {
  item: AppGridItem;
  showIcons: boolean;
  showMenuButton: boolean;
  isDragging: boolean;
  dragTranslateY?: Animated.Value;
  onPress: (item: AppGridItem) => void;
  onLongPress: (item: AppGridItem) => void;
  onPressOut?: () => void;
  onPressMenu?: (item: AppGridItem) => void;
};

/**
 * A name is enough to recognise an app. Icons are opt-in because loading them costs a native
 * round trip per package and a colourful grid works against the point of the launcher.
 */
const AppRow = memo(function AppRow({
  item,
  showIcons,
  showMenuButton,
  isDragging,
  dragTranslateY,
  onPress,
  onLongPress,
  onPressOut,
  onPressMenu,
}: AppRowProps) {
  const theme = useTheme();
  const icon = useIconUri(showIcons ? item.packageName : null);
  const loading = item.label === null;

  const handlePress = useCallback(() => {
    onPress(item);
  }, [item, onPress]);

  const handleLongPress = useCallback(() => {
    onLongPress(item);
  }, [item, onLongPress]);

  const handleMenuPress = useCallback(() => {
    onPressMenu?.(item);
  }, [item, onPressMenu]);

  const rowContent = (
    <>
      <Pressable
        onPress={handlePress}
        onLongPress={handleLongPress}
        onPressOut={onPressOut}
        // A row whose label has not arrived cannot be identified or launched, so it is inert until
        // the installed-app list resolves.
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={
          item.label ? `${item.label}${item.unavailable ? ', unavailable' : ''}` : 'Loading app'
        }
        style={({ pressed }) => [styles.row, pressed && !isDragging && styles.pressed]}>
        {showIcons ? (
          icon ? (
            <Image
              source={{ uri: icon }}
              style={[styles.icon, item.unavailable && styles.unavailable]}
              contentFit="contain"
              // Memory only: the file already lives in cacheDir, and a disk policy made Glide
              // keep a second copy of every icon.
              cachePolicy="memory"
              transition={0}
              recyclingKey={item.packageName}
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
      </Pressable>

      {showMenuButton && onPressMenu && !loading && !isDragging ? (
        <Pressable
          onPress={handleMenuPress}
          accessibilityRole="button"
          accessibilityLabel={`Options for ${item.label}`}
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}>
          <Image
            source={UI_ICONS.moreVertical}
            style={styles.menuIcon}
            tintColor={theme.textSecondary}
            contentFit="contain"
            transition={0}
          />
        </Pressable>
      ) : null}
    </>
  );

  if (isDragging && dragTranslateY) {
    return (
      <Animated.View
        style={[
          styles.rowContainer,
          styles.draggingRow,
          {
            backgroundColor: theme.backgroundElement,
            transform: [{ translateY: dragTranslateY }],
          },
        ]}>
        {rowContent}
      </Animated.View>
    );
  }

  return <View style={styles.rowContainer}>{rowContent}</View>;
});

function keyExtractor(item: AppGridItem): string {
  return item.packageName;
}

function getItemLayout(_: ArrayLike<AppGridItem> | null | undefined, index: number) {
  return { length: APP_ROW_HEIGHT, offset: APP_ROW_HEIGHT * index, index };
}

export function AppGrid({
  items,
  showIcons,
  onPressItem,
  onLongPressItem,
  onReorder,
  onDragStart,
  activeMenuPackage,
  onPressMenu,
  emptyMessage,
  onPressEmpty,
  onSwipeUp,
  paginationKey,
  header,
  footer,
}: AppGridProps) {
  const listRef = useRef<FlatList<AppGridItem>>(null);
  const dragContainerRef = useRef<ViewInstance>(null);
  const scrollOffsetRef = useRef(0);
  const boundsRef = useRef({ topY: 0, bottomY: 0 });
  const [atBottom, setAtBottom] = useState(false);

  const scrollToOffset = useCallback((offset: number) => {
    scrollOffsetRef.current = offset;
    listRef.current?.scrollToOffset({ offset, animated: false });
  }, []);

  const {
    hasOverflow,
    maxScroll,
    handleLayout,
    handleContentSizeChange,
    handleScroll,
    scrollbarProps,
  } = useScrollbar(scrollToOffset);

  const maxScrollRef = useRef(maxScroll);
  useEffect(() => {
    maxScrollRef.current = maxScroll;
  }, [maxScroll]);

  const measureBounds = useCallback(() => {
    dragContainerRef.current?.measureInWindow((_x, y, _width, height) => {
      boundsRef.current = { topY: y, bottomY: y + height };
    });
  }, []);

  const getBounds = useCallback(() => {
    const { topY, bottomY } = boundsRef.current;
    if (bottomY <= topY) {
      return null;
    }
    return {
      topY,
      bottomY,
      scrollOffset: scrollOffsetRef.current,
      maxScroll: maxScrollRef.current,
      scrollTo: scrollbarProps.onScrollToOffset,
    };
  }, [scrollbarProps.onScrollToOffset]);

  const handleCommitOrder = useCallback(
    (orderedPackages: string[]) => {
      onReorder?.(orderedPackages);
    },
    [onReorder]
  );

  const handleTapWithoutDrag = useCallback(
    (packageName: string) => {
      const target = items.find((item) => item.packageName === packageName);
      if (target) {
        onLongPressItem(target);
      }
    },
    [items, onLongPressItem]
  );

  const {
    dragPackage,
    workingItems,
    dragTranslateY,
    dragHandlers,
    touchTrackingHandlers,
    startArmed,
    releaseIfUnmoved,
  } = useDragReorder({
    items,
    rowHeight: APP_ROW_HEIGHT,
    enabled: Boolean(onReorder),
    onCommitOrder: handleCommitOrder,
    onTapWithoutDrag: handleTapWithoutDrag,
    onDragStart,
    getBounds,
  });

  const displayItems = workingItems ?? items;
  const { visibleItems, hasMore, remainingCount, loadMore } = usePagination(
    displayItems,
    paginationKey
  );

  const swipeUpHandlers = useSwipeUp({
    onSwipeUp,
    enabled: !dragPackage && (!hasOverflow || atBottom),
    capture: !dragPackage && (!hasOverflow || atBottom),
  });

  const syncScrollMetrics = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    scrollOffsetRef.current = contentOffset.y;
    const nextAtBottom = contentOffset.y + layoutMeasurement.height >= contentSize.height - 8;
    setAtBottom((prev) => (prev === nextAtBottom ? prev : nextAtBottom));
  }, []);

  const onListContentSizeChange = useCallback(
    (width: number, height: number) => {
      setAtBottom(false);
      handleContentSizeChange(width, height);
    },
    [handleContentSizeChange]
  );

  const handleRowLongPress = useCallback(
    (item: AppGridItem) => {
      if (onReorder) {
        measureBounds();
        startArmed(item.packageName);
      } else {
        onLongPressItem(item);
      }
    },
    [measureBounds, onLongPressItem, onReorder, startArmed]
  );

  const renderItem = useCallback(
    ({ item }: { item: AppGridItem }) => {
      const isDragging = dragPackage === item.packageName;
      return (
        <AppRow
          item={item}
          showIcons={showIcons}
          showMenuButton={activeMenuPackage === item.packageName}
          isDragging={isDragging}
          dragTranslateY={isDragging ? dragTranslateY : undefined}
          onPress={onPressItem}
          onLongPress={handleRowLongPress}
          onPressOut={onReorder ? releaseIfUnmoved : undefined}
          onPressMenu={onPressMenu}
        />
      );
    },
    [
      activeMenuPackage,
      dragPackage,
      dragTranslateY,
      handleRowLongPress,
      onPressItem,
      onPressMenu,
      onReorder,
      releaseIfUnmoved,
      showIcons,
    ]
  );

  const listFooter = useMemo(() => {
    if (!hasMore && !footer) {
      return undefined;
    }
    return (
      <>
        {hasMore ? (
          <Pressable
            onPress={loadMore}
            accessibilityRole="button"
            accessibilityLabel={`Show ${remainingCount} more apps`}
            style={({ pressed }) => [styles.loadMore, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textTertiary">
              Show more ({remainingCount})
            </ThemedText>
          </Pressable>
        ) : null}
        {footer}
      </>
    );
  }, [footer, hasMore, loadMore, remainingCount]);

  if (items.length === 0 && !header) {
    return (
      <View style={styles.container} {...swipeUpHandlers}>
        <Pressable
          onPress={onPressEmpty}
          accessibilityRole="button"
          accessibilityLabel={emptyMessage}
          style={({ pressed }) => [styles.empty, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textTertiary">
            {emptyMessage}
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container} onLayout={handleLayout} {...swipeUpHandlers}>
      <View
        ref={dragContainerRef}
        style={styles.container}
        {...touchTrackingHandlers}
        {...dragHandlers}>
        <Animated.FlatList
          ref={listRef}
          data={visibleItems}
          extraData={`${activeMenuPackage ?? ''}-${dragPackage ?? ''}`}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          getItemLayout={header ? undefined : getItemLayout}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!dragPackage && (onSwipeUp ? hasOverflow : true)}
          scrollEventThrottle={16}
          onContentSizeChange={onListContentSizeChange}
          onScroll={handleScroll}
          onScrollBeginDrag={syncScrollMetrics}
          onScrollEndDrag={syncScrollMetrics}
          onMomentumScrollEnd={syncScrollMetrics}
          onEndReached={hasMore ? loadMore : undefined}
          onEndReachedThreshold={0.4}
          removeClippedSubviews={dragPackage === null}
          initialNumToRender={16}
          maxToRenderPerBatch={16}
          windowSize={5}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <Pressable
              onPress={onPressEmpty}
              accessibilityRole="button"
              accessibilityLabel={emptyMessage}
              style={({ pressed }) => [styles.inlineEmpty, pressed && styles.pressed]}>
              <ThemedText type="small" themeColor="textTertiary">
                {emptyMessage}
              </ThemedText>
            </Pressable>
          }
          ListFooterComponent={listFooter}
        />
        <Scrollbar {...scrollbarProps} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
    paddingTop: Spacing.one,
  },
  rowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    // Exact height (not minHeight) so getItemLayout can predict row positions.
    height: APP_ROW_HEIGHT,
  },
  draggingRow: {
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.two,
    marginHorizontal: -Spacing.two,
    zIndex: 10,
    elevation: 4,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    height: APP_ROW_HEIGHT,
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
  menuButton: {
    width: 44,
    height: 44,
    marginRight: -Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIcon: {
    width: Grid.pickerIconSize,
    height: Grid.pickerIconSize,
  },
  skeleton: {
    width: Grid.skeletonLabelWidth,
    height: Grid.skeletonLabelHeight,
    borderRadius: Radii.small,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.five,
  },
  inlineEmpty: {
    minHeight: APP_ROW_HEIGHT,
    justifyContent: 'center',
  },
  loadMore: {
    minHeight: 44,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
