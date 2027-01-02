import { memo, useCallback, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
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
  onReorderApps: (orderedIds: string[]) => void;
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
  const [isDraggingWorkspaces, setIsDraggingWorkspaces] = useState(false);
  const [isDraggingApps, setIsDraggingApps] = useState(false);

  const handleWorkspaceDragActiveChange = useCallback(
    (active: boolean) => {
      setIsDraggingWorkspaces(active);
      onWorkspaceDragActiveChange(active);
    },
    [onWorkspaceDragActiveChange]
  );

  const handleAppDragActiveChange = useCallback(
    (active: boolean) => {
      setIsDraggingApps(active);
      onAppDragActiveChange(active);
    },
    [onAppDragActiveChange]
  );

  return (
    <ScrollView
      testID="home-arrange-scroll"
      style={styles.scroller}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      scrollEnabled={!isDraggingWorkspaces && !isDraggingApps}>
      <ArrangeWorkspaceGrid
        workspaces={workspaces}
        size={workspaceSize}
        onReorder={onReorderWorkspaces}
        onDragActiveChange={handleWorkspaceDragActiveChange}
        shake={shake}
      />
      <ArrangeAppList
        items={apps}
        showIcons={showIcons}
        onReorder={onReorderApps}
        onDragActiveChange={handleAppDragActiveChange}
        shake={shake}
      />
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  scroller: {
    flex: 1,
  },
  content: {
    paddingTop: Spacing.one,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.five,
  },
});
