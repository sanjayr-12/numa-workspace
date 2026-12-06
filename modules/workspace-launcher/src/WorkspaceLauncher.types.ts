export type InstalledApp = {
  packageName: string;
  activityName: string;
  label: string;
  isSystem: boolean;
};

export type DefaultLauncherResultEvent = {
  granted: boolean;
};

export type LauncherStatus = {
  isDefault: boolean;
  isStale: boolean;
};

export type WorkspaceLauncherModuleEvents = {
  onHomePressed: () => void;
  onDefaultLauncherResult: (params: DefaultLauncherResultEvent) => void;
};

export type WorkspaceLauncherNativeModule = {
  getInstalledApps(): Promise<InstalledApp[]>;
  getIcons(packageNames: string[], greyscale: boolean): Promise<Record<string, string>>;
  launchApp(packageName: string, activityName: string): Promise<boolean>;
  openDialer(): Promise<boolean>;
  openCamera(): Promise<boolean>;
  isDefaultLauncher(): boolean;
  isDefaultLauncherStale(): boolean;
  getLauncherStatus(): LauncherStatus;
  requestDefaultLauncher(): Promise<void>;
  openHomeSettings(): void;
  addListener<EventName extends keyof WorkspaceLauncherModuleEvents>(
    eventName: EventName,
    listener: WorkspaceLauncherModuleEvents[EventName]
  ): { remove(): void };
};
