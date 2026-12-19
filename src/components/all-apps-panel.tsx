import { Image } from 'expo-image';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Scrollbar, useScrollbar } from '@/components/scrollbar';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Grid, Radii, Spacing } from '@/constants/theme';
import { UI_ICONS } from '@/constants/ui-icons';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { usePagination } from '@/hooks/use-pagination';
import { useTheme } from '@/hooks/use-theme';

const ALL_APPS_ROW_HEIGHT = 52;

export type AllAppsItem = {
  packageName: string;
  label: string;
};

type AllAppsPanelProps = {
  items: readonly AllAppsItem[];
  onPressApp: (packageName: string, event?: GestureResponderEvent) => void;
  activeMenuPackage?: string | null;
  onLongPressApp?: (item: AllAppsItem) => void;
  onPressAppMenu?: (item: AllAppsItem) => void;
};

type AllAppsRowProps = {
  item: AllAppsItem;
  showMenuButton: boolean;
  onPress: (packageName: string, event?: GestureResponderEvent) => void;
  onLongPress?: (item: AllAppsItem) => void;
  onPressMenu?: (item: AllAppsItem) => void;
};

const AllAppsRow = memo(function AllAppsRow({
  item,
  showMenuButton,
  onPress,
  onLongPress,
  onPressMenu,
}: AllAppsRowProps) {
  const theme = useTheme();

  const handlePress = useCallback(
    (event: GestureResponderEvent) => {
      onPress(item.packageName, event);
    },
    [item.packageName, onPress]
  );

  const handleLongPress = useCallback(() => {
    onLongPress?.(item);
  }, [item, onLongPress]);

  const handleMenuPress = useCallback(() => {
    onPressMenu?.(item);
  }, [item, onPressMenu]);

  return (
    <View style={styles.rowContainer}>
      <Pressable
        onPress={handlePress}
        onLongPress={onLongPress ? handleLongPress : undefined}
        accessibilityRole="button"
        accessibilityLabel={item.label}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <ThemedText type="default" numberOfLines={1} style={styles.label}>
          {item.label}
        </ThemedText>
      </Pressable>

      {showMenuButton && onPressMenu ? (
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

function keyExtractor(item: AllAppsItem): string {
  return item.packageName;
}

function getItemLayout(_: ArrayLike<AllAppsItem> | null | undefined, index: number) {
  return { length: ALL_APPS_ROW_HEIGHT, offset: ALL_APPS_ROW_HEIGHT * index, index };
}

export const AllAppsPanel = memo(function AllAppsPanel({
  items,
  onPressApp,
  activeMenuPackage,
  onLongPressApp,
  onPressAppMenu,
}: AllAppsPanelProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const keyboardHeight = useKeyboardHeight();

  const [query, setQuery] = useState('');
  const listRef = useRef<FlatList<AllAppsItem>>(null);
  const prevQueryRef = useRef(query);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) {
      return items;
    }
    return items.filter(
      (app) =>
        app.label.toLowerCase().includes(term) || app.packageName.toLowerCase().includes(term)
    );
  }, [items, query]);

  const { visibleItems, hasMore, remainingCount, loadMore } = usePagination(filtered, query);

  const scrollToOffset = useCallback((offset: number) => {
    listRef.current?.scrollToOffset({ offset, animated: false });
  }, []);

  const {
    handleLayout,
    handleContentSizeChange,
    handleScroll,
    resetScrollPosition,
    scrollbarProps,
  } = useScrollbar(scrollToOffset, { insetBottom: insets.bottom + keyboardHeight + Spacing.two });

  useEffect(() => {
    if (prevQueryRef.current === query) {
      return;
    }
    prevQueryRef.current = query;
    resetScrollPosition();
  }, [query, resetScrollPosition]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        setQuery('');
      }
    });
    return () => subscription.remove();
  }, []);

  const handlePressApp = useCallback(
    (packageName: string, event?: GestureResponderEvent) => {
      setQuery('');
      onPressApp(packageName, event);
    },
    [onPressApp]
  );

  const renderItem = useCallback(
    ({ item }: { item: AllAppsItem }) => (
      <AllAppsRow
        item={item}
        showMenuButton={activeMenuPackage === item.packageName}
        onPress={handlePressApp}
        onLongPress={onLongPressApp}
        onPressMenu={onPressAppMenu}
      />
    ),
    [activeMenuPackage, handlePressApp, onLongPressApp, onPressAppMenu]
  );

  const listFooter = useMemo(
    () =>
      hasMore ? (
        <Pressable
          onPress={loadMore}
          accessibilityRole="button"
          accessibilityLabel={`Show ${remainingCount} more apps`}
          style={({ pressed }) => [styles.loadMore, pressed && styles.pressed]}>
          <ThemedText type="small" themeColor="textTertiary">
            Show more ({remainingCount})
          </ThemedText>
        </Pressable>
      ) : undefined,
    [hasMore, loadMore, remainingCount]
  );

  return (
    <View style={styles.container}>
      <View style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={theme.textTertiary}
          style={[styles.searchInput, { color: theme.text }]}
          accessibilityLabel="Search all apps"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {query.length > 0 ? (
          <Pressable
            onPress={() => setQuery('')}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary">
              Clear
            </ThemedText>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.listWrapper} onLayout={handleLayout}>
        <Animated.FlatList
          ref={listRef}
          data={visibleItems}
          extraData={activeMenuPackage}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: insets.bottom + Spacing.five + keyboardHeight },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onContentSizeChange={handleContentSizeChange}
          onScroll={handleScroll}
          onEndReached={hasMore ? loadMore : undefined}
          onEndReachedThreshold={0.4}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          removeClippedSubviews
          initialNumToRender={20}
          maxToRenderPerBatch={20}
          windowSize={7}
          ListEmptyComponent={
            <ThemedText type="small" themeColor="textTertiary" style={styles.empty}>
              No matching apps.
            </ThemedText>
          }
          ListFooterComponent={listFooter}
        />
        <Scrollbar {...scrollbarProps} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchBox: {
    marginHorizontal: Spacing.four,
    borderRadius: Radii.medium,
    paddingLeft: Spacing.three,
    paddingRight: Spacing.two,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    height: 44,
    fontFamily: Fonts.regular,
  },
  clearButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.one,
  },
  listWrapper: {
    flex: 1,
  },
  list: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  rowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ALL_APPS_ROW_HEIGHT,
  },
  row: {
    flex: 1,
    height: ALL_APPS_ROW_HEIGHT,
    justifyContent: 'center',
  },
  label: {
    flexShrink: 1,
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
  loadMore: {
    minHeight: 44,
    justifyContent: 'center',
  },
  empty: {
    paddingTop: Spacing.five,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
