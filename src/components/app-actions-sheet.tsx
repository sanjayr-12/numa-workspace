import { memo, useCallback } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type AppActionShortcut = {
  id: string;
  label: string;
};

type AppActionsSheetProps = {
  appLabel: string;
  unavailable?: boolean;
  shortcuts: readonly AppActionShortcut[];
  removeLabel?: string;
  onOpen: () => void | Promise<void>;
  onOpenShortcut: (shortcutId: string) => void | Promise<void>;
  onOpenAppInfo: () => void | Promise<void>;
  onRemove?: () => void;
  onClose: () => void;
};

type ShortcutRowProps = {
  shortcut: AppActionShortcut;
  onPress: (id: string) => void | Promise<void>;
};

const ShortcutRow = memo(function ShortcutRow({ shortcut, onPress }: ShortcutRowProps) {
  const handlePress = useCallback(() => {
    void onPress(shortcut.id);
  }, [onPress, shortcut.id]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={shortcut.label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <ThemedText type="small" numberOfLines={1}>
        {shortcut.label}
      </ThemedText>
    </Pressable>
  );
});

export function AppActionsSheet({
  appLabel,
  unavailable,
  shortcuts,
  removeLabel,
  onOpen,
  onOpenShortcut,
  onOpenAppInfo,
  onRemove,
  onClose,
}: AppActionsSheetProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.scrim }]}
        onPress={onClose}
        accessibilityLabel="Close app options">
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: theme.backgroundElement,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}
          // Swallow taps inside the sheet so interacting with options does not dismiss it.
          onPress={() => {}}>
          <View style={styles.header}>
            <ThemedText type="default" numberOfLines={1} style={styles.title}>
              {appLabel}
            </ThemedText>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={Spacing.two}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}>
              <ThemedText type="small" themeColor="textSecondary">
                Close
              </ThemedText>
            </Pressable>
          </View>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}>
            {!unavailable && shortcuts.length > 0 ? (
              <View style={[styles.section, { borderBottomColor: theme.border }]}>
                <ThemedText type="small" themeColor="textTertiary" style={styles.sectionLabel}>
                  SHORTCUTS
                </ThemedText>
                {shortcuts.map((shortcut) => (
                  <ShortcutRow key={shortcut.id} shortcut={shortcut} onPress={onOpenShortcut} />
                ))}
              </View>
            ) : null}

            {!unavailable ? (
              <>
                <Pressable
                  onPress={() => {
                    void onOpen();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${appLabel}`}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                  <ThemedText type="default">Open</ThemedText>
                </Pressable>

                <Pressable
                  onPress={() => {
                    void onOpenAppInfo();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`App info for ${appLabel}`}
                  style={({ pressed }) => [styles.infoRow, pressed && styles.pressed]}>
                  <ThemedText type="default">App info</ThemedText>
                  <ThemedText type="small" themeColor="textTertiary">
                    Uninstall, permissions, storage
                  </ThemedText>
                </Pressable>
              </>
            ) : null}

            {removeLabel && onRemove ? (
              <Pressable
                onPress={onRemove}
                accessibilityRole="button"
                accessibilityLabel={removeLabel}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <ThemedText type="default" themeColor="textSecondary">
                  {removeLabel}
                </ThemedText>
              </Pressable>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radii.large,
    borderTopRightRadius: Radii.large,
    paddingTop: Spacing.three,
    maxHeight: '72%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
  },
  title: {
    flex: 1,
  },
  closeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingHorizontal: Spacing.four,
  },
  section: {
    paddingBottom: Spacing.two,
    marginBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionLabel: {
    marginBottom: Spacing.one,
    letterSpacing: 1,
  },
  row: {
    minHeight: 48,
    justifyContent: 'center',
  },
  infoRow: {
    minHeight: 56,
    justifyContent: 'center',
    gap: Spacing.half,
  },
  pressed: {
    opacity: 0.55,
  },
});
