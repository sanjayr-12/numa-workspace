import { memo, useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Radii, Spacing } from '@/constants/theme';
import type { WorkspaceIconId } from '@/constants/workspace-icons';
import { useTheme } from '@/hooks/use-theme';

export type WorkspaceOptionItem = {
  id: string;
  name: string;
  icon: WorkspaceIconId;
  appCount: number;
};

type OptionsPanelProps = {
  workspaces: readonly WorkspaceOptionItem[];
  onAddApps: () => void;
  onOpenSettings: () => void;
  onCreateWorkspace: () => void;
  onEditWorkspace: (id: string) => void;
  onClose: () => void;
};

type OptionRowProps = {
  label: string;
  description: string;
  onPress: () => void;
};

const OptionRow = memo(function OptionRow({ label, description, onPress }: OptionRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.option,
        { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <View style={styles.optionText}>
        <ThemedText type="default">{label}</ThemedText>
        <ThemedText type="small" themeColor="textTertiary">
          {description}
        </ThemedText>
      </View>
    </Pressable>
  );
});

type WorkspaceRowProps = {
  workspace: WorkspaceOptionItem;
  onPress: (id: string) => void;
};

const WorkspaceOptionRow = memo(function WorkspaceOptionRow({
  workspace,
  onPress,
}: WorkspaceRowProps) {
  const theme = useTheme();
  const countLabel = workspace.appCount === 1 ? '1 app' : `${workspace.appCount} apps`;

  const handlePress = useCallback(() => {
    onPress(workspace.id);
  }, [onPress, workspace.id]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={`Edit ${workspace.name}, ${countLabel}`}
      style={({ pressed }) => [
        styles.workspaceRow,
        { backgroundColor: theme.backgroundElement },
        pressed && styles.pressed,
      ]}>
      <WorkspaceIcon icon={workspace.icon} size={Grid.pickerIconSize} />
      <ThemedText type="default" numberOfLines={1} style={styles.workspaceName}>
        {workspace.name}
      </ThemedText>
      <ThemedText type="small" themeColor="textTertiary">
        {countLabel}
      </ThemedText>
    </Pressable>
  );
});

export function OptionsPanel({
  workspaces,
  onAddApps,
  onOpenSettings,
  onCreateWorkspace,
  onEditWorkspace,
  onClose,
}: OptionsPanelProps) {
  const insets = useSafeAreaInsets();

  return (
    <Screen>
      <ScreenHeader title="Options" actionLabel="Close" onAction={onClose} />

      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        <OptionRow label="Add apps" description="Choose what appears on Home" onPress={onAddApps} />
        <OptionRow
          label="New workspace"
          description="Create a folder for a group of apps"
          onPress={onCreateWorkspace}
        />
        <OptionRow
          label="Settings"
          description="Icons, home screen, privacy"
          onPress={onOpenSettings}
        />

        {workspaces.length > 0 ? (
          <>
            <ThemedText type="small" themeColor="textTertiary" style={styles.sectionHeading}>
              WORKSPACES
            </ThemedText>
            {workspaces.map((workspace) => (
              <WorkspaceOptionRow
                key={workspace.id}
                workspace={workspace}
                onPress={onEditWorkspace}
              />
            ))}
          </>
        ) : null}
      </ThemedScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  option: {
    minHeight: 64,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  optionText: {
    flex: 1,
    gap: Spacing.half,
  },
  sectionHeading: {
    marginTop: Spacing.four,
    marginBottom: Spacing.one,
    letterSpacing: 1,
  },
  workspaceRow: {
    minHeight: 56,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  workspaceName: {
    flex: 1,
  },
  pressed: {
    opacity: 0.55,
  },
});
