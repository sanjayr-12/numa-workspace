import type { WorkspaceIconId } from '@/constants/workspace-icons';

export type Workspace = {
  id: string;
  name: string;
  icon: WorkspaceIconId;
  appPackages: string[];
  createdAt: number;
};

export type Settings = {
  showIcons: boolean;
  greyscaleIcons: boolean;
};
