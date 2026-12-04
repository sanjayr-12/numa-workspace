export type Workspace = {
  id: string;
  name: string;
  appPackages: string[];
  createdAt: number;
};

export type Settings = {
  showIcons: boolean;
  greyscaleIcons: boolean;
};
