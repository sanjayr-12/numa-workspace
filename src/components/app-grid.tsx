import { Image } from 'expo-image';
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactElement,
} from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  type FlatList,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { Scrollbar, useScrollbar } from '@/components/scrollbar';
import { ThemedText } from '@/components/themed-text';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { UI_ICONS } from '@/constants/ui-icons';
import { useIconUri } from '@/hooks/use-icon';
import { useSwipeUp } from '@/hooks/use-swipe-up';
import { useTheme } from '@/hooks/use-theme';

export const APP_ROW_HEIGHT = 56;

const BACKGROUND_EDIT_LONG_PRESS_MS = 350;
const BACKGROUND_EDIT_MOVE_TOLERANCE_PX = 8;
const BACKGROUND_EDIT_INTERACTIVE_WINDOW_MS = 800;

export type AppGridItem = {
  itemId: string;
  packageName: string;
  shortcutId?: string;
  /** `null` until the installed-app list resolves. The row shows a skeleton bar, because the raw
   *  package name used to flash before the real label arrived. */
  label: string | null;
  unavailable?: boolean;
};

type AppGridProps = {
  items: AppGridItem[];
  showIcons: boolean;
  onPressItem: (item: AppGridItem, event?: GestureResponderEvent) => void;
  onLongPressItem: (item: AppGridItem) => void;
  activeMenuItemId?: string | null;
  onPressMenu?: (item: AppGridItem) => void;
  emptyMessage: string;
  onPressEmpty: () => void;
  emptyContent?: ReactElement;
  onSwipeUp?: () => void;
  header?: ReactElement;
  headerHeight?: number;
  footer?: ReactElement;
  onEnterEditMode?: () => void;
  interactivePressRef?: MutableRefObject<number>;
};

type AppRowProps = {
  item: AppGridItem;
  showIcons: boolean;
  showMenuButton: boolean;
  onPress: (item: AppGridItem, event?: GestureResponderEvent) => void;
  onLongPress: (item: AppGridItem) => void;
  onPressIn?: (item: AppGridItem) => void;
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
  onPress,
  onLongPress,
  onPressIn,
  onPressOut,
  onPressMenu,
}: AppRowProps) {
  const theme = useTheme();
  const icon = useIconUri(showIcons ? item.packageName : null);
  const loading = item.label === null;

  const handlePress = useCallback(
    (event: GestureResponderEvent) => {
      onPress(item, event);
    },
    [item, onPress]
  );

  const handleLongPress = useCallback(() => {
    onLongPress(item);
  }, [item, onLongPress]);

  const handlePressIn = useCallback(() => {
    onPressIn?.(item);
  }, [item, onPressIn]);

  const handleMenuPress = useCallback(() => {
    onPressMenu?.(item);
  }, [item, onPressMenu]);

  return (
    <View style={styles.rowContainer}>
      <Pressable
        onPress={handlePress}
        onLongPress={handleLongPress}
        delayLongPress={400}
        onPressIn={handlePressIn}
        onPressOut={onPressOut}
        // A row whose label has not arrived cannot be identified or launched, so it is inert until
        // the installed-app list resolves.
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={
          item.label
            ? `${item.label}${item.shortcutId ? ', shortcut' : ''}${item.unavailable ? ', unavailable' : ''}`
            : 'Loading app'
        }
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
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

      {showMenuButton && onPressMenu && !loading ? (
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
    </View>
  );
});

function keyExtractor(item: AppGridItem): string {
  return item.itemId;
}

export const AppGrid = memo(function AppGrid({
  items,
  showIcons,
  onPressItem,
  onLongPressItem,
  activeMenuItemId,
  onPressMenu,
  emptyMessage,
  onPressEmpty,
  emptyContent,
  onSwipeUp,
  header,
  headerHeight = 0,
  footer,
  onEnterEditMode,
  interactivePressRef,
}: AppGridProps) {
  const listRef = useRef<FlatList<AppGridItem>>(null);
  const backgroundTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backgroundStartRef = useRef({ x: 0, y: 0 });
  const [atBottom, setAtBottom] = useState(false);

  const onEnterEditModeRef = useRef(onEnterEditMode);

  useEffect(() => {
    onEnterEditModeRef.current = onEnterEditMode;
  }, [onEnterEditMode]);

  const scrollToOffset = useCallback((offset: number) => {
    listRef.current?.scrollToOffset({ offset, animated: false });
  }, []);

  const { hasOverflow, handleLayout, handleContentSizeChange, handleScroll, scrollbarProps } =
    useScrollbar(scrollToOffset);

  const cancelBackgroundTimer = useCallback(() => {
    if (backgroundTimerRef.current !== null) {
      clearTimeout(backgroundTimerRef.current);
      backgroundTimerRef.current = null;
    }
  }, []);

  useEffect(() => cancelBackgroundTimer, [cancelBackgroundTimer]);

  const handleBackgroundTouchStart = useCallback(
    (event: GestureResponderEvent) => {
      if (!onEnterEditModeRef.current) {
        return;
      }

      cancelBackgroundTimer();
      backgroundStartRef.current = {
        x: event.nativeEvent.pageX,
        y: event.nativeEvent.pageY,
      };
      backgroundTimerRef.current = setTimeout(() => {
        backgroundTimerRef.current = null;
        const lastInteractivePress = interactivePressRef?.current ?? 0;
        if (
          lastInteractivePress > 0 &&
          Date.now() - lastInteractivePress < BACKGROUND_EDIT_INTERACTIVE_WINDOW_MS
        ) {
          return;
        }
        onEnterEditModeRef.current?.();
      }, BACKGROUND_EDIT_LONG_PRESS_MS);
    },
    [cancelBackgroundTimer, interactivePressRef]
  );

  const handleBackgroundTouchMove = useCallback(
    (event: GestureResponderEvent) => {
      if (backgroundTimerRef.current === null) {
        return;
      }
      const dx = event.nativeEvent.pageX - backgroundStartRef.current.x;
      const dy = event.nativeEvent.pageY - backgroundStartRef.current.y;
      if (Math.hypot(dx, dy) > BACKGROUND_EDIT_MOVE_TOLERANCE_PX) {
        cancelBackgroundTimer();
      }
    },
    [cancelBackgroundTimer]
  );

  const handleBackgroundTouchEnd = useCallback(() => {
    cancelBackgroundTimer();
    if (interactivePressRef) {
      interactivePressRef.current = 0;
    }
  }, [cancelBackgroundTimer, interactivePressRef]);

  const handleRowPressIn = useCallback(() => {
    if (interactivePressRef) {
      interactivePressRef.current = Date.now();
    }
  }, [interactivePressRef]);

  const handleRowPressOut = useCallback(() => {
    if (interactivePressRef) {
      interactivePressRef.current = 0;
    }
  }, [interactivePressRef]);

  const swipeUpEnabled = !hasOverflow || atBottom;
  const swipeUpHandlers = useSwipeUp({
    onSwipeUp,
    enabled: swipeUpEnabled,
    capture: swipeUpEnabled,
  });

  const syncScrollMetrics = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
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

  const headerOffset = header ? headerHeight : 0;
  const getItemLayout = useCallback(
    (_: ArrayLike<AppGridItem> | null | undefined, index: number) => ({
      length: APP_ROW_HEIGHT,
      offset: headerOffset + APP_ROW_HEIGHT * index,
      index,
    }),
    [headerOffset]
  );

  const renderItem = useCallback(
    ({ item }: { item: AppGridItem }) => (
      <AppRow
        item={item}
        showIcons={showIcons}
        showMenuButton={activeMenuItemId === item.itemId}
        onPress={onPressItem}
        onLongPress={onLongPressItem}
        onPressIn={handleRowPressIn}
        onPressOut={handleRowPressOut}
        onPressMenu={onPressMenu}
      />
    ),
    [
      activeMenuItemId,
      handleRowPressIn,
      handleRowPressOut,
      onLongPressItem,
      onPressItem,
      onPressMenu,
      showIcons,
    ]
  );

  if (items.length === 0 && !header) {
    return (
      <View style={styles.container} {...swipeUpHandlers}>
        {emptyContent ? (
          <View style={styles.emptySetup}>{emptyContent}</View>
        ) : (
          <Pressable
            onPress={onPressEmpty}
            accessibilityRole="button"
            accessibilityLabel={emptyMessage}
            style={({ pressed }) => [styles.empty, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textTertiary">
              {emptyMessage}
            </ThemedText>
          </Pressable>
        )}
      </View>
    );
  }

  return (
    <View
      style={styles.container}
      onLayout={handleLayout}
      {...swipeUpHandlers}
      onTouchStart={onEnterEditMode ? handleBackgroundTouchStart : undefined}
      onTouchMove={onEnterEditMode ? handleBackgroundTouchMove : undefined}
      onTouchEnd={onEnterEditMode ? handleBackgroundTouchEnd : undefined}
      onTouchCancel={onEnterEditMode ? handleBackgroundTouchEnd : undefined}>
      <Animated.FlatList
        ref={listRef}
        data={items}
        extraData={activeMenuItemId}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        scrollEnabled={onSwipeUp ? hasOverflow : true}
        scrollEventThrottle={16}
        onContentSizeChange={onListContentSizeChange}
        onScroll={handleScroll}
        onScrollBeginDrag={syncScrollMetrics}
        onScrollEndDrag={syncScrollMetrics}
        onMomentumScrollEnd={syncScrollMetrics}
        removeClippedSubviews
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
        ListFooterComponent={footer}
      />
      <Scrollbar {...scrollbarProps} />
    </View>
  );
});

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
  emptySetup: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  inlineEmpty: {
    minHeight: APP_ROW_HEIGHT,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
