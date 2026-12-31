import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen, ScreenHeader } from '@/components/screen';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedScrollView } from '@/components/themed-scroll-view';
import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import type { LayoutSnapshot } from '../repository';
import { hasSetupContent } from '../setup-draft';

type StarterPreviewProps = {
  draft: LayoutSnapshot;
  appLabelsByPackage: ReadonlyMap<string, string>;
  onBack: () => void;
  onEditHome: () => void;
  onEditWorkspace: (id: string) => void;
  onRemoveWorkspace: (id: string) => void;
  onAddWorkspace: () => void;
  onUse: () => void;
};

function appSummary(keys: readonly string[], labels: ReadonlyMap<string, string>): string {
  if (keys.length === 0) {
    return 'No apps yet.';
  }
  return keys.map((key) => labels.get(key) ?? key).join(', ');
}

export function StarterPreview({
  draft,
  appLabelsByPackage,
  onBack,
  onEditHome,
  onEditWorkspace,
  onRemoveWorkspace,
  onAddWorkspace,
  onUse,
}: StarterPreviewProps) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const hasContent = hasSetupContent(draft);

  return (
    <Screen>
      <ScreenHeader title="Review setup" onBack={onBack} backAccessibilityLabel="Back to choices" />

      <ThemedScrollView
        scrollbarInsetBottom={insets.bottom}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.six }]}>
        <ThemedText type="small" themeColor="textSecondary">
          This is only a preview. Nothing is saved until you tap Use this setup.
        </ThemedText>

        <SettingsSection title="HOME">
          <SettingsRow
            label="Home apps"
            description={appSummary(draft.homeApps, appLabelsByPackage)}
            onPress={onEditHome}
            accessibilityLabel={`Edit Home apps, ${draft.homeApps.length} selected`}
          />
        </SettingsSection>

        {draft.workspaces.map((workspace) => (
          <SettingsSection key={workspace.id} title={workspace.name}>
            <SettingsRow
              leading={<WorkspaceIcon icon={workspace.icon} size={Grid.pickerIconSize} />}
              label="Workspace apps"
              description={appSummary(workspace.appPackages, appLabelsByPackage)}
              onPress={() => onEditWorkspace(workspace.id)}
              accessibilityLabel={`Edit ${workspace.name}, ${workspace.appPackages.length} apps`}
              divider
            />
            <SettingsRow
              label="Remove workspace"
              onPress={() => onRemoveWorkspace(workspace.id)}
              accessibilityLabel={`Remove ${workspace.name}`}
            />
          </SettingsSection>
        ))}

        <SettingsSection>
          <SettingsRow
            label="Add workspace"
            description="Create another folder of apps on Home."
            onPress={onAddWorkspace}
            accessibilityLabel="Add workspace"
          />
        </SettingsSection>

        {!hasContent ? (
          <ThemedText type="small" themeColor="textSecondary">
            Add an app or workspace to continue, or go back and start with an empty Home screen.
          </ThemedText>
        ) : null}
      </ThemedScrollView>

      <Pressable
        onPress={hasContent ? onUse : undefined}
        disabled={!hasContent}
        accessibilityRole="button"
        accessibilityLabel="Use this setup"
        accessibilityState={{ disabled: !hasContent }}
        style={({ pressed }) => [
          styles.submit,
          {
            backgroundColor: hasContent ? theme.accent : theme.backgroundElement,
            height: 56,
            marginBottom: insets.bottom,
          },
          pressed && hasContent && styles.pressed,
        ]}>
        <ThemedText type="smallBold" themeColor={hasContent ? 'onAccent' : 'textTertiary'}>
          Use this setup
        </ThemedText>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  submit: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.55,
  },
});
