import type { ThemeName, WorkspaceIconStyle } from '@/constants/theme';
import type { SortOrder } from '@/constants/sort';
import type { WorkspaceIconId } from '@/constants/workspace-icons';

export type Workspace = {
  id: string;
  name: string;
  icon: WorkspaceIconId;
  sortOrder: SortOrder;
  appPackages: string[];
  createdAt: number;
};

export type Settings = {
  theme: ThemeName;
  showIcons: boolean;
  greyscaleIcons: boolean;
  iconStyle: WorkspaceIconStyle;
  disableFriction: boolean;
};
