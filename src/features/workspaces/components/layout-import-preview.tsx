import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedText } from '@/components/themed-text';
import { WorkspaceIcon } from '@/components/workspace-icon';
import { Grid } from '@/constants/theme';

import type { LayoutImportSummary } from '../layout-import';

type LayoutImportPreviewProps = {
  summary: LayoutImportSummary;
  warningsCount: number;
  replacing: boolean;
};

function describeApps(total: number, available: number, labels: readonly string[]): string {
  if (total === 0) {
    return 'No apps';
  }
  const suffix = total === 1 ? 'app' : 'apps';
  const count =
    available === total ? `${total} ${suffix}` : `${available} of ${total} ${suffix} here`;
  if (labels.length === 0) {
    return count;
  }
  const visible = labels.length > 3 ? labels.slice(0, 2) : labels;
  const preview = visible.join(', ');
  const extra = labels.length - visible.length;
  return `${count} · ${preview}${extra > 0 ? ` +${extra} more` : ''}`;
}

export function LayoutImportPreview({
  summary,
  warningsCount,
  replacing,
}: LayoutImportPreviewProps) {
  return (
    <>
      {summary.missingApps > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {summary.missingApps === 1
            ? '1 app is not installed here and stays hidden until installed.'
            : `${summary.missingApps} apps are not installed here and stay hidden until installed.`}
        </ThemedText>
      ) : null}
      {warningsCount > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          Some entries in this file were skipped.
        </ThemedText>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {replacing
          ? 'Importing replaces your current Home apps, workspaces, and sorting. Theme and other settings stay the same.'
          : 'Theme and other settings stay the same.'}
      </ThemedText>

      <SettingsSection title="Pinned on Home">
        <SettingsRow
          leading={<WorkspaceIcon icon="star" size={Grid.pickerIconSize} />}
          label="Home apps"
          description={describeApps(
            summary.home.total,
            summary.home.available,
            summary.home.labels
          )}
        />
      </SettingsSection>

      {summary.workspaces.length > 0 ? (
        <SettingsSection title={`Workspaces · ${summary.workspaces.length}`}>
          {summary.workspaces.map((workspace, index) => (
            <SettingsRow
              key={workspace.id}
              leading={<WorkspaceIcon icon={workspace.icon} size={Grid.pickerIconSize} />}
              label={workspace.name}
              description={describeApps(
                workspace.totalApps,
                workspace.availableApps,
                workspace.labels
              )}
              divider={index < summary.workspaces.length - 1}
            />
          ))}
        </SettingsSection>
      ) : null}
    </>
  );
}
