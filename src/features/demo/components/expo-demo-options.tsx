import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { isDemoMode } from '@/features/demo/demo';
import { useWorkspaceActions } from '@/features/workspaces/workspace-provider';

type ExpoDemoOptionsProps = {
  onGoHome: () => void;
  onPreviewFirstRun: () => void;
};

export function ExpoDemoOptions({ onGoHome, onPreviewFirstRun }: ExpoDemoOptionsProps) {
  const { clearDemoLayout, resetDemoLayout } = useWorkspaceActions();

  if (!isDemoMode) {
    return null;
  }

  return (
    <SettingsSection title="EXPO GO PREVIEW">
      <SettingsRow
        label="Clear Home and workspaces"
        description="Preview the empty Home screen. Demo apps stay available."
        onPress={() => {
          clearDemoLayout();
          onGoHome();
        }}
        accessibilityLabel="Clear Home and workspaces"
        divider
      />
      <SettingsRow
        label="Reset demo data"
        description="Restore the default demo workspaces and Home apps."
        onPress={() => {
          resetDemoLayout();
          onGoHome();
        }}
        accessibilityLabel="Reset demo data"
        divider
      />
      <SettingsRow
        label="Preview first-run setup"
        description="Open the welcome and starter flow again."
        onPress={onPreviewFirstRun}
        accessibilityLabel="Preview first-run setup"
      />
    </SettingsSection>
  );
}
