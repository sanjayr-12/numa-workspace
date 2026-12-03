export type Workspace = {
  id: string;
  name: string;
  appPackages: string[];
  createdAt: number;
};

export type Settings = {
  greyscaleIcons: boolean;
  holdToLaunchPackages: string[];
};
