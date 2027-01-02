import type { ThemeName, WorkspaceIconStyle } from '@/constants/theme';
import type { ShortcutItem } from '@/constants/launcher-items';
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

export type ImportedLayout = {
  homeApps: string[];
  homeSortOrder: SortOrder;
  homeWorkspaceSortOrder: SortOrder;
  workspaces: Workspace[];
  shortcutItems: ShortcutItem[];
};

export type Settings = {
  theme: ThemeName;
  showIcons: boolean;
  greyscaleIcons: boolean;
  iconStyle: WorkspaceIconStyle;
  disableFriction: boolean;
};
