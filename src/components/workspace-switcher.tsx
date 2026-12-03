import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type WorkspaceOption = {
  id: string;
  name: string;
};

type WorkspaceSwitcherProps = {
  visible: boolean;
  workspaces: WorkspaceOption[];
  activeWorkspaceId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onManage: () => void;
  onClose: () => void;
};

export function WorkspaceSwitcher({
  visible,
  workspaces,
  activeWorkspaceId,
  onSelect,
  onCreate,
  onManage,
  onClose,
}: WorkspaceSwitcherProps) {
  const theme = useTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close switcher">
        <Pressable
          style={[styles.sheet, { backgroundColor: theme.backgroundElement }]}
          // Swallow taps so interacting with the sheet does not dismiss it.
          onPress={() => {}}>
          <ThemedText type="small" themeColor="textTertiary" style={styles.heading}>
            WORKSPACES
          </ThemedText>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}>
            {workspaces.map((workspace) => {
              const isActive = workspace.id === activeWorkspaceId;
              return (
                <Pressable
                  key={workspace.id}
                  onPress={() => onSelect(workspace.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Switch to ${workspace.name}`}
                  accessibilityState={{ selected: isActive }}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                  <ThemedText type={isActive ? 'default' : 'small'}>{workspace.name}</ThemedText>
                  {isActive ? (
                    <ThemedText type="small" themeColor="textTertiary">
                      active
                    </ThemedText>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={[styles.actions, { borderTopColor: theme.border }]}>
            <Pressable
              onPress={onCreate}
              accessibilityRole="button"
              accessibilityLabel="Create a new workspace"
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
              <ThemedText type="small">New workspace</ThemedText>
            </Pressable>
            <Pressable
              onPress={onManage}
              accessibilityRole="button"
              accessibilityLabel="Manage the active workspace"
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
              <ThemedText type="small" themeColor="textSecondary">
                Manage
              </ThemedText>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radii.large,
    borderTopRightRadius: Radii.large,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.four,
    maxHeight: '70%',
  },
  heading: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
    letterSpacing: 1,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingHorizontal: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    minHeight: 52,
    borderRadius: Radii.medium,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    marginTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  action: {
    minHeight: 44,
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
