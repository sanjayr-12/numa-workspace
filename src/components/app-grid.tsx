import { Image } from 'expo-image';
import {
  createContext,
  memo,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type MutableRefObject,
  type ReactElement,
} from 'react';
import {
  Animated,
  FlatList,
  Pressable,
  StyleSheet,
  View,
  type FlatListProps,
  type GestureResponderEvent,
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

const BACKGROUND_EDIT_LONG_PRESS_MS = 350;
const BACKGROUND_EDIT_MOVE_TOLERANCE_PX = 8;
const BACKGROUND_EDIT_INTERACTIVE_WINDOW_MS = 800;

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
  onPressItem: (item: AppGridItem, event?: GestureResponderEvent) => void;
  onLongPressItem: (item: AppGridItem) => void;
  onReorder?: (orderedPackages: string[]) => void;
  onDragStart?: () => void;
  onDragActiveChange?: (active: boolean) => void;
  activeMenuPackage?: string | null;
  onPressMenu?: (item: AppGridItem) => void;
  emptyMessage: string;
  onPressEmpty: () => void;
  onSwipeUp?: () => void;
  paginationKey?: string;
  header?: ReactElement;
  footer?: ReactElement;
  editing?: boolean;
  onEnterEditMode?: () => void;
  interactivePressRef?: MutableRefObject<number>;
  dragLocked?: boolean;
  shakeRotate?: Animated.AnimatedInterpolation<string | number> | null;
};

type AppRowProps = {
  item: AppGridItem;
  showIcons: boolean;
  showMenuButton: boolean;
  isDragging: boolean;
  shiftY: number;
  dragTranslateY: Animated.Value;
  editing: boolean;
  shakeRotate: Animated.AnimatedInterpolation<string | number> | null;
  onPress: (item: AppGridItem, event?: GestureResponderEvent) => void;
  onLongPress: (item: AppGridItem) => void;
  onPressIn?: (item: AppGridItem) => void;
  onPressOut?: () => void;
  onPressMenu?: (item: AppGridItem) => void;
};

const DragPackageContext = createContext<string | null>(null);

type DragCellProps = ComponentProps<
  NonNullable<FlatListProps<AppGridItem>['CellRendererComponent']>
>;

const DragCell = memo(function DragCell({
  cellKey: _cellKey,
  index: _index,
  item,
  style,
  children,
  ...rest
}: DragCellProps) {
  const draggingPackage = useContext(DragPackageContext);
  const candidate = item as AppGridItem | undefined;
  const isDragging = draggingPackage !== null && candidate?.packageName === draggingPackage;

  return (
    <View {...rest} style={[style, isDragging ? styles.draggingCell : styles.idleCell]}>
      {children}
    </View>
  );
});

/**
 * A name is enough to recognise an app. Icons are opt-in because loading them costs a native
 * round trip per package and a colourful grid works against the point of the launcher.
 */
const AppRow = memo(function AppRow({
  item,
  showIcons,
  showMenuButton,
  isDragging,
  shiftY,
  dragTranslateY,
  editing,
  shakeRotate,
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

  const transform: (
    | { translateY: Animated.Value | number }
    | { rotate: Animated.AnimatedInterpolation<string | number> }
  )[] = [];
  if (isDragging) {
    transform.push({ translateY: dragTranslateY });
  } else if (shiftY !== 0) {
    transform.push({ translateY: shiftY });
  }
  if (shakeRotate && !isDragging) {
    transform.push({ rotate: shakeRotate });
  }

  // Keep Animated.View mounted across idle and dragging states: swapping View <-> Animated.View
  // mid-press unmounts the Pressable under the finger and drops the cell on Android Fabric.
  const animatedStyle = [
    styles.rowContainer,
    isDragging && styles.draggingRow,
    isDragging && { backgroundColor: theme.backgroundElement },
    transform.length > 0 && { transform },
  ];

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={editing ? undefined : handlePress}
        onLongPress={editing ? undefined : handleLongPress}
        delayLongPress={400}
        onPressIn={handlePressIn}
        onPressOut={onPressOut}
        // A row whose label has not arrived cannot be identified or launched, so it is inert until
        // the installed-app list resolves.
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel={
          item.label
            ? `${item.label}${item.unavailable ? ', unavailable' : ''}${editing ? ', rearrange mode' : ''}`
            : 'Loading app'
        }
        accessibilityHint={editing ? 'Drag to rearrange' : undefined}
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

      {showMenuButton && !editing && onPressMenu && !loading ? (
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
    </Animated.View>
  );
});

function keyExtractor(item: AppGridItem): string {
  return item.packageName;
}

function getItemLayout(_: ArrayLike<AppGridItem> | null | undefined, index: number) {
  return { length: APP_ROW_HEIGHT, offset: APP_ROW_HEIGHT * index, index };
}

export const AppGrid = memo(function AppGrid({
  items,
  showIcons,
  onPressItem,
  onLongPressItem,
  onReorder,
  onDragStart,
  onDragActiveChange,
  activeMenuPackage,
  onPressMenu,
  emptyMessage,
  onPressEmpty,
  onSwipeUp,
  paginationKey,
  header,
  footer,
  editing = false,
  onEnterEditMode,
  interactivePressRef,
  dragLocked = false,
  shakeRotate = null,
}: AppGridProps) {
  const listRef = useRef<FlatList<AppGridItem>>(null);
  const dragContainerRef = useRef<ViewInstance>(null);
  const scrollOffsetRef = useRef(0);
  const boundsRef = useRef({ topY: 0, bottomY: 0 });
  const backgroundTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backgroundStartRef = useRef({ x: 0, y: 0 });
  const [atBottom, setAtBottom] = useState(false);

  const editingRef = useRef(editing);
  const onEnterEditModeRef = useRef(onEnterEditMode);

  useEffect(() => {
    editingRef.current = editing;
  }, [editing]);

  useEffect(() => {
    onEnterEditModeRef.current = onEnterEditMode;
  }, [onEnterEditMode]);

  const { visibleItems, hasMore, remainingCount, loadMore } = usePagination(items, paginationKey);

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

  const cancelBackgroundTimer = useCallback(() => {
    if (backgroundTimerRef.current !== null) {
      clearTimeout(backgroundTimerRef.current);
      backgroundTimerRef.current = null;
    }
  }, []);

  useEffect(() => cancelBackgroundTimer, [cancelBackgroundTimer]);

  const handleBackgroundTouchStart = useCallback(
    (event: GestureResponderEvent) => {
      if (!onEnterEditModeRef.current || editingRef.current) {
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
          editingRef.current ||
          (lastInteractivePress > 0 &&
            Date.now() - lastInteractivePress < BACKGROUND_EDIT_INTERACTIVE_WINDOW_MS)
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
    (orderedVisiblePackages: string[]) => {
      if (!onReorder) {
        return;
      }
      if (orderedVisiblePackages.length < items.length) {
        const tail = items.slice(orderedVisiblePackages.length).map((item) => item.packageName);
        onReorder([...orderedVisiblePackages, ...tail]);
        return;
      }
      onReorder(orderedVisiblePackages);
    },
    [items, onReorder]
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
    dragIndex,
    targetIndex,
    hasMoved,
    dragTranslateY,
    dragHandlers,
    touchTrackingHandlers,
    startArmed,
    releaseIfUnmoved,
  } = useDragReorder({
    items: visibleItems,
    rowHeight: APP_ROW_HEIGHT,
    enabled: Boolean(onReorder),
    onCommitOrder: handleCommitOrder,
    onTapWithoutDrag: editing ? undefined : handleTapWithoutDrag,
    onDragStart,
    onArmChange: onDragActiveChange,
    getBounds,
  });

  const handleRowPressIn = useCallback(
    (item: AppGridItem) => {
      if (interactivePressRef) {
        interactivePressRef.current = Date.now();
      }
      if (dragLocked || !editingRef.current) {
        return;
      }
      measureBounds();
      startArmed(item.packageName);
    },
    [dragLocked, interactivePressRef, measureBounds, startArmed]
  );

  const handleRowPressOut = useCallback(() => {
    if (interactivePressRef) {
      interactivePressRef.current = 0;
    }
    if (onReorder) {
      releaseIfUnmoved();
    }
  }, [interactivePressRef, onReorder, releaseIfUnmoved]);

  const swipeUpEnabled = !dragPackage && !dragLocked && !editing && (!hasOverflow || atBottom);
  const swipeUpHandlers = useSwipeUp({
    onSwipeUp,
    enabled: swipeUpEnabled,
    capture: swipeUpEnabled,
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
    ({ item, index }: { item: AppGridItem; index: number }) => {
      const isDragging = dragPackage === item.packageName;
      let shiftY = 0;
      if (dragIndex >= 0 && targetIndex >= 0 && !isDragging) {
        if (dragIndex < targetIndex && index > dragIndex && index <= targetIndex) {
          shiftY = -APP_ROW_HEIGHT;
        } else if (targetIndex < dragIndex && index >= targetIndex && index < dragIndex) {
          shiftY = APP_ROW_HEIGHT;
        }
      }

      return (
        <AppRow
          item={item}
          showIcons={showIcons}
          showMenuButton={
            !editing && activeMenuPackage === item.packageName && !(isDragging && hasMoved)
          }
          isDragging={isDragging}
          shiftY={shiftY}
          dragTranslateY={dragTranslateY}
          editing={editing}
          shakeRotate={shakeRotate}
          onPress={onPressItem}
          onLongPress={handleRowLongPress}
          onPressIn={handleRowPressIn}
          onPressOut={handleRowPressOut}
          onPressMenu={onPressMenu}
        />
      );
    },
    [
      activeMenuPackage,
      dragIndex,
      dragPackage,
      dragTranslateY,
      editing,
      handleRowLongPress,
      handleRowPressIn,
      handleRowPressOut,
      hasMoved,
      onPressItem,
      onPressMenu,
      shakeRotate,
      showIcons,
      targetIndex,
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
    <DragPackageContext.Provider value={dragPackage}>
      <View
        style={styles.container}
        onLayout={handleLayout}
        {...swipeUpHandlers}
        onTouchStart={onEnterEditMode ? handleBackgroundTouchStart : undefined}
        onTouchMove={onEnterEditMode ? handleBackgroundTouchMove : undefined}
        onTouchEnd={onEnterEditMode ? handleBackgroundTouchEnd : undefined}
        onTouchCancel={onEnterEditMode ? handleBackgroundTouchEnd : undefined}>
        <View
          ref={dragContainerRef}
          style={styles.container}
          {...touchTrackingHandlers}
          {...dragHandlers}>
          <Animated.FlatList
            ref={listRef}
            data={visibleItems}
            extraData={`${activeMenuPackage ?? ''}-${dragPackage ?? ''}-${dragIndex}-${targetIndex}-${hasMoved ? 1 : 0}`}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            CellRendererComponent={onReorder ? DragCell : undefined}
            getItemLayout={header ? undefined : getItemLayout}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            scrollEnabled={!dragPackage && !dragLocked && (onSwipeUp ? hasOverflow : true)}
            scrollEventThrottle={16}
            onContentSizeChange={onListContentSizeChange}
            onScroll={handleScroll}
            onScrollBeginDrag={syncScrollMetrics}
            onScrollEndDrag={syncScrollMetrics}
            onMomentumScrollEnd={syncScrollMetrics}
            onEndReached={hasMore ? loadMore : undefined}
            onEndReachedThreshold={0.4}
            // Keep view clipping constant during drags; toggling removeClippedSubviews mid-touch
            // causes Android Fabric to detach or hide the active cell.
            removeClippedSubviews={!onReorder}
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
    </DragPackageContext.Provider>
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
  idleCell: {
    zIndex: 0,
  },
  draggingCell: {
    zIndex: 100,
    elevation: 6,
  },
  draggingRow: {
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.two,
    marginHorizontal: -Spacing.two,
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
