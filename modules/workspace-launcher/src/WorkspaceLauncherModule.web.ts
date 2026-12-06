import { NativeModule, registerWebModule } from 'expo';

import { InstalledApp, WorkspaceLauncherModuleEvents } from './WorkspaceLauncher.types';

class WorkspaceLauncherModuleWeb extends NativeModule<WorkspaceLauncherModuleEvents> {
  async getInstalledApps(): Promise<InstalledApp[]> {
    return [];
  }

  async getIcons(): Promise<Record<string, string>> {
    return {};
  }

  async launchApp(): Promise<boolean> {
    return false;
  }

  async openDialer(): Promise<boolean> {
    return false;
  }

  async openCamera(): Promise<boolean> {
    return false;
  }

  isDefaultLauncher(): boolean {
    return false;
  }

  isDefaultLauncherStale(): boolean {
    return false;
  }

  getLauncherStatus() {
    return { isDefault: false, isStale: false };
  }

  async requestDefaultLauncher(): Promise<void> {}

  openHomeSettings(): void {}
}

export default registerWebModule(WorkspaceLauncherModuleWeb, 'WorkspaceLauncher');
