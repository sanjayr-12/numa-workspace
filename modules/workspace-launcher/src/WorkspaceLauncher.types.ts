export type InstalledApp = {
  packageName: string;
  activityName: string;
  label: string;
  isSystem: boolean;
};

export type LauncherStatus = {
  isDefault: boolean;
  isStale: boolean;
};

export type DefaultLauncherResultEvent = {
  granted: boolean;
};

export type WorkspaceLauncherModuleEvents = {
  onHomePressed: () => void;
  onDefaultLauncherResult: (params: DefaultLauncherResultEvent) => void;
  onAppsChanged: () => void;
};

export type WorkspaceLauncherNativeModule = {
  getInstalledApps(): Promise<InstalledApp[]>;
  getIcons(packageNames: string[], greyscale: boolean): Promise<Record<string, string>>;
  clearIconCache(): Promise<void>;
  launchApp(packageName: string, activityName: string): Promise<boolean>;
  openDialer(): Promise<boolean>;
  openCamera(): Promise<boolean>;
  getLauncherStatus(): Promise<LauncherStatus>;
  requestDefaultLauncher(): Promise<void>;
  openHomeSettings(): Promise<void>;
  addListener<EventName extends keyof WorkspaceLauncherModuleEvents>(
    eventName: EventName,
    listener: WorkspaceLauncherModuleEvents[EventName]
  ): { remove(): void };
};
