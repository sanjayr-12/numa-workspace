import type { ViewProps } from 'react-native';

export type WorkspaceClockViewProps = ViewProps & {
  color: string;
  fontSize?: number;
};

export type AppCategory =
  | 'game'
  | 'audio'
  | 'video'
  | 'image'
  | 'social'
  | 'news'
  | 'maps'
  | 'productivity'
  | 'accessibility';

export type InstalledApp = {
  packageName: string;
  activityName: string;
  label: string;
  isSystem: boolean;
  applicationCategory?: AppCategory;
};

export type AppShortcut = {
  id: string;
  packageName: string;
  label: string;
};

export type LauncherStatus = {
  isDefault: boolean;
  isStale: boolean;
};

export type BatteryStatus = {
  percentage: number;
  charging: boolean;
};

export type DefaultLauncherResultEvent = {
  granted: boolean;
};

export type AppsChangedEvent = {
  packages: string[];
};

export type WorkspaceLauncherModuleEvents = {
  onHomePressed: () => void;
  onDefaultLauncherResult: (params: DefaultLauncherResultEvent) => void;
  onAppsChanged: (params?: AppsChangedEvent) => void;
  onBatteryChanged: (params: BatteryStatus) => void;
  onDateChanged: () => void;
};

export type WorkspaceLauncherNativeModule = {
  getInstalledApps(): Promise<InstalledApp[]>;
  getIcons(packageNames: string[], greyscale: boolean): Promise<Record<string, string>>;
  clearIconCache(): Promise<void>;
  launchApp(
    packageName: string,
    activityName: string,
    sourceX?: number,
    sourceY?: number
  ): Promise<boolean>;
  openDialer(): Promise<boolean>;
  openCamera(): Promise<boolean>;
  openSearch(): Promise<boolean>;
  openClock(): Promise<boolean>;
  openCalendar(): Promise<boolean>;
  openAppInfo(packageName: string, activityName: string): Promise<boolean>;
  getAppShortcuts(packageName: string): Promise<AppShortcut[]>;
  startAppShortcut(packageName: string, shortcutId: string): Promise<boolean>;
  getLauncherStatus(): Promise<LauncherStatus>;
  getBatteryStatus(): Promise<BatteryStatus>;
  requestDefaultLauncher(): Promise<void>;
  openHomeSettings(): Promise<void>;
  refreshWindow(): Promise<void>;
  addListener<EventName extends keyof WorkspaceLauncherModuleEvents>(
    eventName: EventName,
    listener: WorkspaceLauncherModuleEvents[EventName]
  ): { remove(): void };
};
