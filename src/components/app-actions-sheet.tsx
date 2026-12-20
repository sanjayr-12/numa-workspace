import { Image } from 'expo-image';
import { memo, useCallback } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Grid, Radii, Spacing } from '@/constants/theme';
import { UI_ICONS } from '@/constants/ui-icons';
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
  onAddShortcut?: (shortcutId: string) => void;
  shortcutDestinationLabel?: string;
  addedShortcutIds?: ReadonlySet<string>;
  onAddToHome?: () => void;
  homeContainsApp?: boolean;
  onAddToWorkspace?: () => void;
  onRemove?: () => void;
  onClose: () => void;
};

type ShortcutRowProps = {
  shortcut: AppActionShortcut;
  added?: boolean;
  destinationLabel?: string;
  onPress: (id: string) => void | Promise<void>;
  onAdd?: (id: string) => void;
};

const ShortcutRow = memo(function ShortcutRow({
  shortcut,
  added = false,
  destinationLabel,
  onPress,
  onAdd,
}: ShortcutRowProps) {
  const theme = useTheme();

  const handlePress = useCallback(() => {
    void onPress(shortcut.id);
  }, [onPress, shortcut.id]);

  const handleAdd = useCallback(() => {
    onAdd?.(shortcut.id);
  }, [onAdd, shortcut.id]);

  const addLabel = added
    ? `${shortcut.label} already in ${destinationLabel ?? 'this list'}`
    : `Add ${shortcut.label} to ${destinationLabel ?? 'this list'}`;

  return (
    <View style={styles.shortcutRow}>
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={shortcut.label}
        style={({ pressed }) => [styles.shortcutMain, pressed && styles.pressed]}>
        <ThemedText type="small" numberOfLines={1}>
          {shortcut.label}
        </ThemedText>
      </Pressable>
      {onAdd ? (
        <Pressable
          onPress={handleAdd}
          disabled={added}
          accessibilityRole="button"
          accessibilityLabel={addLabel}
          accessibilityState={{ disabled: added }}
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.shortcutAddButton, pressed && styles.pressed]}>
          <Image
            source={added ? UI_ICONS.check : UI_ICONS.plus}
            style={styles.shortcutAddIcon}
            tintColor={added ? theme.accent : theme.textSecondary}
            contentFit="contain"
            transition={0}
          />
        </Pressable>
      ) : null}
    </View>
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
  onAddShortcut,
  shortcutDestinationLabel,
  addedShortcutIds,
  onAddToHome,
  homeContainsApp = false,
  onAddToWorkspace,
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
                <ThemedText type="section" style={styles.sectionLabel}>
                  SHORTCUTS
                </ThemedText>
                {shortcuts.map((shortcut) => (
                  <ShortcutRow
                    key={shortcut.id}
                    shortcut={shortcut}
                    added={addedShortcutIds?.has(shortcut.id)}
                    destinationLabel={shortcutDestinationLabel}
                    onPress={onOpenShortcut}
                    onAdd={onAddShortcut}
                  />
                ))}
              </View>
            ) : null}

            {!unavailable && (onAddToHome || onAddToWorkspace) ? (
              <View style={[styles.section, { borderBottomColor: theme.border }]}>
                <ThemedText type="section" style={styles.sectionLabel}>
                  ADD TO
                </ThemedText>
                {onAddToHome ? (
                  <Pressable
                    onPress={homeContainsApp ? undefined : onAddToHome}
                    disabled={homeContainsApp}
                    accessibilityRole="button"
                    accessibilityLabel={
                      homeContainsApp ? `${appLabel} is already on Home` : `Add ${appLabel} to Home`
                    }
                    accessibilityState={{ disabled: homeContainsApp }}
                    style={({ pressed }) => [styles.addRow, pressed && styles.pressed]}>
                    <ThemedText
                      type="small"
                      themeColor={homeContainsApp ? 'textSecondary' : 'text'}>
                      {homeContainsApp ? 'Added to Home' : 'Add to Home'}
                    </ThemedText>
                    <Image
                      source={homeContainsApp ? UI_ICONS.check : UI_ICONS.plus}
                      style={styles.addIcon}
                      tintColor={homeContainsApp ? theme.accent : theme.textSecondary}
                      contentFit="contain"
                      transition={0}
                    />
                  </Pressable>
                ) : null}
                {onAddToWorkspace ? (
                  <Pressable
                    onPress={onAddToWorkspace}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${appLabel} to a workspace`}
                    style={({ pressed }) => [styles.addRow, pressed && styles.pressed]}>
                    <ThemedText type="small">Add to workspace</ThemedText>
                    <Image
                      source={UI_ICONS.arrowLeft}
                      style={[styles.addIcon, styles.chevron]}
                      tintColor={theme.textSecondary}
                      contentFit="contain"
                      transition={0}
                    />
                  </Pressable>
                ) : null}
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
                  <ThemedText type="small" themeColor="textSecondary">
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
  },
  shortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: Spacing.two,
  },
  shortcutMain: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
  },
  shortcutAddButton: {
    width: 44,
    height: 44,
    marginRight: -Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutAddIcon: {
    width: Grid.pickerIconSize,
    height: Grid.pickerIconSize,
  },
  addRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  addIcon: {
    width: Grid.pickerIconSize,
    height: Grid.pickerIconSize,
  },
  chevron: {
    transform: [{ rotate: '180deg' }],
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
