import type {
  InstalledApp,
  WorkspaceLauncherModuleEvents,
  WorkspaceLauncherNativeModule,
} from '@modules/numa-space/src/WorkspaceLauncher.types';

import { DEMO_INSTALLED_APPS, DEMO_SHORTCUTS, demoIconUri } from '@/features/demo/demo';

/**
 * Stand-in for the Kotlin module so the real screens can be exercised in Expo Go. Every method
 * mirrors the native contract; the compiler fails the build if one goes missing.
 */
export function createDemoLauncherModule(): WorkspaceLauncherNativeModule {
  let isDefault = false;
  let apps: InstalledApp[] | null = null;

  return {
    async getInstalledApps() {
      apps ??= DEMO_INSTALLED_APPS.map((app) => ({ ...app }));
      return apps;
    },

    async getIcons(packageNames) {
      const uris: Record<string, string> = {};
      for (const packageName of packageNames) {
        const uri = demoIconUri(packageName);
        if (uri) {
          uris[packageName] = uri;
        }
      }
      return uris;
    },

    async clearIconCache() {},

    // Resolving true keeps callers on the happy path: a false launch sends Home to the picker and the
    // folder screen to manage, which would derail flow checks with navigation that is not under test.
    async launchApp() {
      return true;
    },

    async openDialer() {
      return true;
    },

    async openCamera() {
      return true;
    },

    async openSearch() {
      return true;
    },

    async openClock() {
      return true;
    },

    async openCalendar() {
      return true;
    },

    async openAppInfo() {
      return true;
    },

    async getAppShortcuts(packageName) {
      return DEMO_SHORTCUTS[packageName] ?? [];
    },

    async startAppShortcut() {
      return true;
    },

    async getLauncherStatus() {
      return { isDefault, isStale: false };
    },

    async getBatteryStatus() {
      return { percentage: 82, charging: true };
    },

    async requestDefaultLauncher() {
      isDefault = true;
    },

    async openHomeSettings() {},

    async refreshWindow() {},

    addListener<EventName extends keyof WorkspaceLauncherModuleEvents>(
      _eventName: EventName,
      _listener: WorkspaceLauncherModuleEvents[EventName]
    ) {
      return { remove: () => {} };
    },
  };
}
