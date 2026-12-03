import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radii, Spacing } from '@/constants/theme';
import { useApps } from '@/features/apps/apps-provider';
import { InstalledApp } from '@/features/apps/launcher';
import { useWorkspaces } from '@/features/workspaces/workspace-provider';
import { useTheme } from '@/hooks/use-theme';

export default function PickerScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const theme = useTheme();

  const params = useLocalSearchParams<{ workspaceId?: string }>();
  const { workspaces, activeWorkspace, setWorkspaceApps } = useWorkspaces();
  const { apps, getIcon, ensureIcons } = useApps();

  const workspace =
    workspaces.find((candidate) => candidate.id === params.workspaceId) ?? activeWorkspace;

  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(workspace?.appPackages ?? [])
  );
  const [query, setQuery] = useState('');
  const [showSystem, setShowSystem] = useState(false);

  useEffect(() => {
    ensureIcons(apps.map((app) => app.packageName));
  }, [apps, ensureIcons]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return apps.filter((app) => {
      if (!showSystem && app.isSystem) {
        return false;
      }
      if (!term) {
        return true;
      }
      return app.label.toLowerCase().includes(term) || app.packageName.includes(term);
    });
  }, [apps, query, showSystem]);

  const toggle = (packageName: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(packageName)) {
        next.delete(packageName);
      } else {
        next.add(packageName);
      }
      return next;
    });
  };

  const confirm = () => {
    if (!workspace) {
      router.back();
      return;
    }

    const known = new Set(apps.map((app) => app.packageName));
    // Keep previously saved packages that are currently uninstalled so re-installing restores them.
    const retained = workspace.appPackages.filter((name) => !known.has(name));
    setWorkspaceApps(workspace.id, [...retained, ...selected]);
    router.back();
  };

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top + Spacing.three }]}>
      <View style={styles.header}>
        <ThemedText type="subtitle" numberOfLines={1} style={styles.title}>
          Add apps
        </ThemedText>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          hitSlop={Spacing.two}>
          <ThemedText type="small" themeColor="textSecondary">
            Cancel
          </ThemedText>
        </Pressable>
      </View>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search"
        placeholderTextColor={theme.textTertiary}
        style={[
          styles.search,
          { backgroundColor: theme.backgroundElement, color: theme.text },
        ]}
        accessibilityLabel="Search installed apps"
        autoCorrect={false}
        returnKeyType="search"
      />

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

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.packageName}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <PickerRow
            app={item}
            icon={getIcon(item.packageName)}
            selected={selected.has(item.packageName)}
            onToggle={() => toggle(item.packageName)}
          />
        )}
        ListEmptyComponent={
          <ThemedText type="small" themeColor="textTertiary" style={styles.empty}>
            No matching apps.
          </ThemedText>
        }
      />

      <Pressable
        onPress={confirm}
        accessibilityRole="button"
        accessibilityLabel={`Save selection, ${selected.size} apps`}
        style={({ pressed }) => [
          styles.confirm,
          { backgroundColor: theme.accent, paddingBottom: insets.bottom + Spacing.three },
          pressed && styles.pressed,
        ]}>
        <ThemedText type="smallBold" style={styles.confirmLabel}>
          {selected.size === 0 ? 'Done' : `Add ${selected.size}`}
        </ThemedText>
      </Pressable>
    </ThemedView>
  );
}

type PickerRowProps = {
  app: InstalledApp;
  icon?: string;
  selected: boolean;
  onToggle: () => void;
};

function PickerRow({ app, icon, selected, onToggle }: PickerRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={app.label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowIcon}>
        {icon ? (
          <Image source={{ uri: icon }} style={styles.icon} contentFit="contain" />
        ) : null}
      </View>

      <View style={styles.rowLabel}>
        <ThemedText type="small" numberOfLines={1}>
          {app.label}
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
        {selected ? <View style={styles.checkDot} /> : null}
      </View>
    </Pressable>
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
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
  },
  title: {
    flexShrink: 1,
  },
  search: {
    marginHorizontal: Spacing.four,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    minHeight: 44,
  },
  systemToggle: {
    paddingHorizontal: Spacing.four,
    minHeight: 44,
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.six,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 56,
  },
  rowIcon: {
    width: 32,
    height: 32,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: Radii.small,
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
    backgroundColor: '#FFFFFF',
  },
  confirm: {
    minHeight: 56,
    paddingTop: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmLabel: {
    color: '#FFFFFF',
  },
  empty: {
    paddingTop: Spacing.five,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
