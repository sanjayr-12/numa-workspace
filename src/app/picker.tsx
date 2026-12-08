import { useLocalSearchParams, useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { Scrollbar, useScrollbar } from '@/components/scrollbar';
import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { useApps } from '@/features/apps/apps-provider';
import { InstalledApp } from '@/features/apps/launcher';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { usePagination } from '@/hooks/use-pagination';
import { useTheme } from '@/hooks/use-theme';

const PICKER_ROW_HEIGHT = 56;

type PickerRowProps = {
  packageName: string;
  label: string;
  selected: boolean;
  onToggle: (packageName: string) => void;
};

const PickerRow = memo(function PickerRow({
  packageName,
  label,
  selected,
  onToggle,
}: PickerRowProps) {
  const theme = useTheme();

  const handlePress = useCallback(() => {
    onToggle(packageName);
  }, [onToggle, packageName]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowLabel}>
        <ThemedText type="small" numberOfLines={1}>
          {label}
        </ThemedText>
      </View>

      <View
        style={[
          styles.check,
          {
            borderColor: selected ? theme.accent : theme.border,
            backgroundColor: selected ? theme.accent : 'transparent',
          },
        ]}>
        {selected ? <View style={[styles.checkDot, { backgroundColor: theme.onAccent }]} /> : null}
      </View>
    </Pressable>
  );
});

function keyExtractor(app: InstalledApp): string {
  return app.packageName;
}

function getItemLayout(_: ArrayLike<InstalledApp> | null | undefined, index: number) {
  return { length: PICKER_ROW_HEIGHT, offset: PICKER_ROW_HEIGHT * index, index };
}

export default function PickerScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useTheme();
  const keyboardHeight = useKeyboardHeight();

  const params = useLocalSearchParams<{ workspaceId?: string }>();
  const { homeApps, workspaces, setHomeApps, setWorkspaceApps } = useWorkspaces();
  const { apps } = useApps();

  const workspace = params.workspaceId
    ? workspaces.find((candidate) => candidate.id === params.workspaceId)
    : undefined;
  const initialPackages = useMemo(
    () => (params.workspaceId ? (workspace?.appPackages ?? []) : homeApps),
    [homeApps, params.workspaceId, workspace]
  );

  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialPackages));
  const [query, setQuery] = useState('');
  const [showSystem, setShowSystem] = useState(false);

  const listRef = useRef<FlatList<InstalledApp>>(null);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return apps.filter((app) => {
      if (!showSystem && app.isSystem) {
        return false;
      }
      if (!term) {
        return true;
      }
      return app.label.toLowerCase().includes(term) || app.packageName.toLowerCase().includes(term);
    });
  }, [apps, query, showSystem]);

  const paginationKey = `${query}-${showSystem}`;
  const prevPaginationKeyRef = useRef(paginationKey);
  const { visibleItems, hasMore, remainingCount, loadMore } = usePagination(
    filtered,
    paginationKey
  );

  const scrollToOffset = useCallback((offset: number) => {
    listRef.current?.scrollToOffset({ offset, animated: false });
  }, []);

  const {
    handleLayout,
    handleContentSizeChange,
    handleScroll,
    resetScrollPosition,
    scrollbarProps,
  } = useScrollbar(scrollToOffset, { insetBottom: keyboardHeight + Spacing.two });

  useEffect(() => {
    if (prevPaginationKeyRef.current === paginationKey) {
      return;
    }
    prevPaginationKeyRef.current = paginationKey;
    resetScrollPosition();
  }, [paginationKey, resetScrollPosition]);

  const toggle = useCallback((packageName: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(packageName)) {
        next.delete(packageName);
      } else {
        next.add(packageName);
      }
      return next;
    });
  }, []);

  const confirm = useCallback(() => {
    if (params.workspaceId && !workspace) {
      router.back();
      return;
    }

    const known = new Set(apps.map((app) => app.packageName));
    // Keep previously saved packages that are currently uninstalled so re-installing restores them.
    const retained = initialPackages.filter((name) => !known.has(name));
    const nextPackages = [...retained, ...selected];

    if (workspace) {
      setWorkspaceApps(workspace.id, nextPackages);
    } else {
      setHomeApps(nextPackages);
    }
    router.back();
  }, [
    apps,
    initialPackages,
    params.workspaceId,
    router,
    selected,
    setHomeApps,
    setWorkspaceApps,
    workspace,
  ]);

  const renderItem = useCallback(
    ({ item }: { item: InstalledApp }) => (
      <PickerRow
        packageName={item.packageName}
        label={item.label}
        selected={selected.has(item.packageName)}
        onToggle={toggle}
      />
    ),
    [selected, toggle]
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
    <Screen>
      <ScreenHeader
        title={workspace ? workspace.name : 'Add apps'}
        actionLabel="Cancel"
        onAction={() => router.back()}
      />

      <View style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={theme.textTertiary}
          style={[styles.searchInput, { color: theme.text }]}
          accessibilityLabel="Search installed apps"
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

      <Pressable
        onPress={() => setShowSystem((value) => !value)}
        accessibilityRole="switch"
        accessibilityState={{ checked: showSystem }}
        accessibilityLabel="Show preinstalled system apps"
        style={({ pressed }) => [styles.systemToggle, pressed && styles.pressed]}>
        <ThemedText type="small" themeColor="textSecondary">
          {showSystem ? 'Hide preinstalled apps' : 'Show preinstalled apps'}
        </ThemedText>
      </Pressable>

      <View style={styles.listWrapper}>
        <Animated.FlatList
          ref={listRef}
          data={visibleItems}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Spacing.five + keyboardHeight },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onLayout={handleLayout}
          onContentSizeChange={handleContentSizeChange}
          onScroll={handleScroll}
          onEndReached={hasMore ? loadMore : undefined}
          onEndReachedThreshold={0.4}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          removeClippedSubviews
          initialNumToRender={14}
          maxToRenderPerBatch={14}
          updateCellsBatchingPeriod={50}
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

      <Pressable
        onPress={confirm}
        accessibilityRole="button"
        accessibilityLabel={`Save selection, ${selected.size} apps`}
        style={({ pressed }) => [
          styles.confirm,
          {
            backgroundColor: theme.accent,
            height: 56,
            marginBottom: insets.bottom,
          },
          pressed && styles.pressed,
        ]}>
        <ThemedText type="smallBold" themeColor="onAccent">
          {selected.size === 0 ? 'Done' : `Add ${selected.size}`}
        </ThemedText>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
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
  },
  clearButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.one,
  },
  systemToggle: {
    paddingHorizontal: Spacing.four,
    height: 44,
    justifyContent: 'center',
  },
  listWrapper: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: Spacing.four,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    height: PICKER_ROW_HEIGHT,
  },
  rowLabel: {
    flex: 1,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDot: {
    width: 8,
    height: 8,
    borderRadius: Radii.pill,
  },
  loadMore: {
    minHeight: 44,
    justifyContent: 'center',
  },
  confirm: {
    alignItems: 'center',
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
