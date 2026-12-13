import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

import { ArrangeAppList } from '@/components/arrange-app-list';
import { ArrangeWorkspaceGrid } from '@/components/arrange-workspace-grid';
import type { AppGridItem } from '@/components/app-grid';
import type { WorkspaceTileItem } from '@/components/workspace-grid';
import { Spacing } from '@/constants/theme';

type HomeArrangeViewProps = {
  workspaces: WorkspaceTileItem[];
  workspaceSize: { width: number; height: number } | null;
  apps: AppGridItem[];
  showIcons: boolean;
  onReorderWorkspaces: (orderedIds: string[]) => void;
  onReorderApps: (orderedPackages: string[]) => void;
  onWorkspaceDragActiveChange: (active: boolean) => void;
  onAppDragActiveChange: (active: boolean) => void;
  shake: SharedValue<number>;
};

export const HomeArrangeView = memo(function HomeArrangeView({
  workspaces,
  workspaceSize,
  apps,
  showIcons,
  onReorderWorkspaces,
  onReorderApps,
  onWorkspaceDragActiveChange,
  onAppDragActiveChange,
  shake,
}: HomeArrangeViewProps) {
  return (
    <View style={styles.container}>
      <ArrangeWorkspaceGrid
        workspaces={workspaces}
        size={workspaceSize}
        onReorder={onReorderWorkspaces}
        onDragActiveChange={onWorkspaceDragActiveChange}
        shake={shake}
      />
      <ArrangeAppList
        items={apps}
        showIcons={showIcons}
        onReorder={onReorderApps}
        onDragActiveChange={onAppDragActiveChange}
        shake={shake}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Spacing.one,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
  },
});
