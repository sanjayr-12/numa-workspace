import type { ViewProps } from 'react-native';

export type WorkspaceClockViewProps = ViewProps & {
  color: string;
  fontSize?: number;
};

export type NowPlayingWaveViewProps = ViewProps & {
  color: string;
  intensity?: number;
};

export type InstalledApp = {
  packageName: string;
  activityName: string;
  label: string;
  isSystem: boolean;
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

export type DefaultLauncherResultEvent = {
  granted: boolean;
};

export type AppsChangedEvent = {
  packages: string[];
};

export type NowPlayingEvent = {
  playing: boolean;
  intensity: number;
};

export type WorkspaceLauncherModuleEvents = {
  onHomePressed: () => void;
  onDefaultLauncherResult: (params: DefaultLauncherResultEvent) => void;
  onAppsChanged: (params?: AppsChangedEvent) => void;
  onPlaybackChanged: (params: NowPlayingEvent) => void;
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
  openAppInfo(packageName: string, activityName: string): Promise<boolean>;
  getAppShortcuts(packageName: string): Promise<AppShortcut[]>;
  startAppShortcut(packageName: string, shortcutId: string): Promise<boolean>;
  getLauncherStatus(): Promise<LauncherStatus>;
  requestDefaultLauncher(): Promise<void>;
  openHomeSettings(): Promise<void>;
  startNowPlaying(): Promise<void>;
  stopNowPlaying(): Promise<void>;
  addListener<EventName extends keyof WorkspaceLauncherModuleEvents>(
    eventName: EventName,
    listener: WorkspaceLauncherModuleEvents[EventName]
  ): { remove(): void };
};
