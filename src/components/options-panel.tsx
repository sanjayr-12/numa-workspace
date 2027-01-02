import { memo, useCallback, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Spacing } from '@/constants/theme';
import type { WorkspaceIconId } from '@/constants/workspace-icons';

export type WorkspaceOptionItem = {
  id: string;
  name: string;
  icon: WorkspaceIconId;
  appCount: number;
};

type OptionsPanelProps = {
  topSection?: ReactNode;
  workspaces: readonly WorkspaceOptionItem[];
  onAddApps: () => void;
  onOpenSettings: () => void;
  onCreateWorkspace: () => void;
  onEditWorkspace: (id: string) => void;
  onExportLayout?: () => void;
  onImportLayout?: () => void;
  canExportLayout?: boolean;
  layoutError?: string | null;
  onClose: () => void;
};

type WorkspaceRowProps = {
  workspace: WorkspaceOptionItem;
  onPress: (id: string) => void;
  divider: boolean;
};

const WorkspaceOptionRow = memo(function WorkspaceOptionRow({
  workspace,
  onPress,
  divider,
}: WorkspaceRowProps) {
  const countLabel = workspace.appCount === 1 ? '1 app' : `${workspace.appCount} apps`;

  const handlePress = useCallback(() => {
    onPress(workspace.id);
  }, [onPress, workspace.id]);

  return (
    <SettingsRow
      leading={<WorkspaceIcon icon={workspace.icon} size={Grid.pickerIconSize} />}
      label={workspace.name}
      trailing={
        <ThemedText type="small" themeColor="textSecondary">
          {countLabel}
        </ThemedText>
      }
      onPress={handlePress}
      accessibilityLabel={`Edit ${workspace.name}, ${countLabel}`}
      divider={divider}
    />
  );
});

export function OptionsPanel({
  topSection,
  workspaces,
  onAddApps,
  onOpenSettings,
  onCreateWorkspace,
  onEditWorkspace,
  onExportLayout,
  onImportLayout,
  canExportLayout = false,
  layoutError = null,
  onClose,
}: OptionsPanelProps) {
  const insets = useSafeAreaInsets();

  return (
    <Screen>
      <ScreenHeader title="Options" actionLabel="Close" onAction={onClose} />

      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}>
        {topSection}

        <SettingsSection>
          <SettingsRow
            label="Add apps"
            description="Choose what appears on Home"
            onPress={onAddApps}
            divider
          />
          <SettingsRow
            label="New workspace"
            description="Create a folder of apps shown on Home"
            onPress={onCreateWorkspace}
            divider
          />
          <SettingsRow
            label="Settings"
            description="Icons, home screen, privacy"
            onPress={onOpenSettings}
          />
        </SettingsSection>

        <SettingsSection title="LAYOUT">
          <SettingsRow
            label="Export layout"
            description={
              canExportLayout ? 'Save a file to share with someone else' : 'Nothing to export yet'
            }
            onPress={canExportLayout ? onExportLayout : undefined}
            accessibilityLabel={canExportLayout ? 'Export layout' : undefined}
            divider
          />
          <SettingsRow
            label="Import layout"
            description="Replace this layout from a shared file"
            onPress={onImportLayout}
            accessibilityLabel="Import layout"
            divider={Boolean(layoutError)}
          />
          {layoutError ? (
            <SettingsRow
              label="Couldn't export layout"
              description={layoutError}
              accessibilityLabel="Export layout failed"
            />
          ) : null}
        </SettingsSection>

        {workspaces.length > 0 ? (
          <SettingsSection title="WORKSPACES">
            {workspaces.map((workspace, index) => (
              <WorkspaceOptionRow
                key={workspace.id}
                workspace={workspace}
                onPress={onEditWorkspace}
                divider={index < workspaces.length - 1}
              />
            ))}
          </SettingsSection>
        ) : null}
      </ThemedScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
});
