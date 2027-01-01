import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { SetupHeader } from './setup-header';
import { Screen } from '@/components/screen';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Spacing } from '@/constants/theme';

import type { LayoutSnapshot } from '../repository';
import { hasSetupContent } from '../setup-draft';

type StarterPreviewProps = {
  draft: LayoutSnapshot;
  appLabelsByPackage: ReadonlyMap<string, string>;
  onBack: () => void;
  onEditHome: () => void;
  onEditWorkspace: (id: string) => void;
  onAddWorkspace: () => void;
  onUse: () => void;
};

function describeApps(keys: readonly string[], labels: ReadonlyMap<string, string>): string {
  if (keys.length === 0) {
    return 'No apps yet';
  }
  const visible = keys.length > 3 ? keys.slice(0, 2) : keys;
  const preview = visible.map((key) => labels.get(key) ?? key).join(', ');
  const extra = keys.length - visible.length;
  const count = `${keys.length} ${keys.length === 1 ? 'app' : 'apps'}`;
  return `${count} · ${preview}${extra > 0 ? ` +${extra} more` : ''}`;
}

export function StarterPreview({
  draft,
  appLabelsByPackage,
  onBack,
  onEditHome,
  onEditWorkspace,
  onAddWorkspace,
  onUse,
}: StarterPreviewProps) {
  const insets = useSafeAreaInsets();
  const hasContent = hasSetupContent(draft);

  return (
    <Screen>
      <SetupHeader step={2} onBack={onBack} />

      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.four }]}>
        <View style={styles.intro}>
          <ThemedText type="subtitle" accessibilityRole="header">
            Review your Home
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Tap a row to edit. Nothing is saved until you create your Home.
          </ThemedText>
        </View>
        <SettingsSection title="Pinned on Home">
          <SettingsRow
            leading={<WorkspaceIcon icon="star" accent size={Grid.pickerIconSize} />}
            label="Home apps"
            description={
              draft.homeApps.length
                ? describeApps(draft.homeApps, appLabelsByPackage)
                : 'Choose apps for one-tap access'
            }
            onPress={onEditHome}
            accessibilityLabel={`Edit Home apps, ${draft.homeApps.length} selected`}
          />
        </SettingsSection>

        <SettingsSection title={`Workspaces · ${draft.workspaces.length}`}>
          {draft.workspaces.map((workspace) => {
            const countLabel = `${workspace.appPackages.length} ${
              workspace.appPackages.length === 1 ? 'app' : 'apps'
            }`;
            return (
              <SettingsRow
                key={workspace.id}
                leading={<WorkspaceIcon accent icon={workspace.icon} size={Grid.pickerIconSize} />}
                label={workspace.name}
                description={describeApps(workspace.appPackages, appLabelsByPackage)}
                onPress={() => onEditWorkspace(workspace.id)}
                accessibilityLabel={`Edit ${workspace.name}, ${countLabel}`}
                divider
              />
            );
          })}
          <SettingsRow
            leading={<WorkspaceIcon icon="folder" size={Grid.pickerIconSize} muted />}
            label="New workspace"
            description="Add another folder."
            onPress={onAddWorkspace}
            accessibilityLabel="Add workspace"
          />
        </SettingsSection>

        {!hasContent ? (
          <ThemedText type="small" themeColor="textSecondary">
            Add an app or workspace to continue.
          </ThemedText>
        ) : null}
      </ThemedScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
        <PrimaryButton label="Create my Home" onPress={onUse} disabled={!hasContent} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: Spacing.two },
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  footer: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
});
