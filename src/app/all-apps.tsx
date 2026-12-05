import { useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radii, Spacing } from '@/constants/theme';
import { useApps } from '@/features/apps/apps-provider';
import { launchApp } from '@/features/apps/launcher';
import { useTheme } from '@/hooks/use-theme';

type AllAppsRowProps = {
  label: string;
  packageName: string;
  onPress: (packageName: string) => void;
};

const AllAppsRow = memo(function AllAppsRow({ label, packageName, onPress }: AllAppsRowProps) {
  return (
    <Pressable
      onPress={() => onPress(packageName)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <ThemedText type="default" numberOfLines={1}>
        {label}
      </ThemedText>
    </Pressable>
  );
});

export default function AllAppsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useTheme();

  const { apps, appsByPackage } = useApps();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) {
      return apps;
    }
    return apps.filter(
      (app) => app.label.toLowerCase().includes(term) || app.packageName.includes(term)
    );
  }, [apps, query]);

  const open = useCallback(
    async (packageName: string) => {
      const app = appsByPackage.get(packageName);
      if (!app) {
        return;
      }
      await launchApp(app.packageName, app.activityName);
    },
    [appsByPackage]
  );

  const renderItem = useCallback(
    ({ item }: { item: { label: string; packageName: string } }) => (
      <AllAppsRow label={item.label} packageName={item.packageName} onPress={open} />
    ),
    [open]
  );

  const keyExtractor = useCallback(
    (item: { packageName: string }) => item.packageName,
    []
  );

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top + Spacing.three }]}>
      <View style={styles.header}>
        <ThemedText type="subtitle">All apps</ThemedText>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back to workspace"
          hitSlop={Spacing.two}
          style={styles.headerAction}>
          <ThemedText type="small" themeColor="textSecondary">
            Done
          </ThemedText>
        </Pressable>
      </View>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search"
        placeholderTextColor={theme.textTertiary}
        style={[styles.search, { backgroundColor: theme.backgroundElement, color: theme.text }]}
        accessibilityLabel="Search all apps"
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
      />

      <FlatList
        data={filtered}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.five }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={20}
        maxToRenderPerBatch={20}
        windowSize={9}
        ListEmptyComponent={
          <ThemedText type="small" themeColor="textTertiary" style={styles.empty}>
            No matching apps.
          </ThemedText>
        }
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
  },
  headerAction: {
    minHeight: 44,
    justifyContent: 'center',
  },
  search: {
    marginHorizontal: Spacing.four,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    height: 44,
  },
  list: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  row: {
    minHeight: 52,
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
