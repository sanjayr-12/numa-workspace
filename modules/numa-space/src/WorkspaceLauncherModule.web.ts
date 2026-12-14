import { NativeModule, registerWebModule } from 'expo';

import {
  AppShortcut,
  InstalledApp,
  LauncherStatus,
  WorkspaceLauncherModuleEvents,
} from './WorkspaceLauncher.types';

class WorkspaceLauncherModuleWeb extends NativeModule<WorkspaceLauncherModuleEvents> {
  async getInstalledApps(): Promise<InstalledApp[]> {
    return [];
  }

  async getIcons(): Promise<Record<string, string>> {
    return {};
  }

  async clearIconCache(): Promise<void> {}

  async launchApp(): Promise<boolean> {
    return false;
  }

  async openDialer(): Promise<boolean> {
    return false;
  }

  async openCamera(): Promise<boolean> {
    return false;
  }

  async openSearch(): Promise<boolean> {
    return false;
  }

  async openClock(): Promise<boolean> {
    return false;
  }

  async openAppInfo(): Promise<boolean> {
    return false;
  }

  async getAppShortcuts(): Promise<AppShortcut[]> {
    return [];
  }

  async startAppShortcut(): Promise<boolean> {
    return false;
  }

  async getLauncherStatus(): Promise<LauncherStatus> {
    return { isDefault: false, isStale: false };
  }

  async requestDefaultLauncher(): Promise<void> {}

  async openHomeSettings(): Promise<void> {}

  async startNowPlaying(): Promise<void> {}

  async stopNowPlaying(): Promise<void> {}
}

export default registerWebModule(WorkspaceLauncherModuleWeb, 'WorkspaceLauncher');
