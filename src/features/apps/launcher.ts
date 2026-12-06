import WorkspaceLauncherModule from '@modules/workspace-launcher/src/WorkspaceLauncherModule';
import type {
  InstalledApp,
  WorkspaceLauncherModuleEvents,
  WorkspaceLauncherNativeModule,
} from '@modules/workspace-launcher/src/WorkspaceLauncher.types';

export type { InstalledApp };

/**
 * The Kotlin module only exists in a development or release build. In Expo Go `module` is null,
 * and every call below degrades to a safe no-op so the UI can render an honest state instead of
 * crashing during the import graph.
 */
const module: WorkspaceLauncherNativeModule | null = WorkspaceLauncherModule;

export const isNativeAvailable = module !== null;

let cache: InstalledApp[] | null = null;

export async function loadInstalledApps(): Promise<InstalledApp[]> {
  if (!module) {
    return [];
  }

  if (cache) {
    return cache;
  }

  try {
    const apps = await module.getInstalledApps();
    cache = apps;
    return apps;
  } catch (error) {
    console.warn('Unable to read the installed app list', error);
    return [];
  }
}

export function invalidateInstalledApps(): void {
  cache = null;
}

export async function getIcons(
  packageNames: string[],
  greyscale: boolean
): Promise<Record<string, string>> {
  if (!module) {
    return {};
  }

  try {
    return await module.getIcons(packageNames, greyscale);
  } catch (error) {
    console.warn('Unable to load app icons', error);
    return {};
  }
}

export async function launchApp(packageName: string, activityName: string): Promise<boolean> {
  if (!module) {
    return false;
  }

  try {
    return await module.launchApp(packageName, activityName);
  } catch (error) {
    console.warn('Unable to launch app', packageName, error);
    return false;
  }
}

export async function openDialer(): Promise<boolean> {
  if (!module) {
    return false;
  }

  try {
    return await module.openDialer();
  } catch (error) {
    console.warn('Unable to open the dialer', error);
    return false;
  }
}

export async function openCamera(): Promise<boolean> {
  if (!module) {
    return false;
  }

  try {
    return await module.openCamera();
  } catch (error) {
    console.warn('Unable to open the camera', error);
    return false;
  }
}

export function getLauncherStatus(): { isDefault: boolean; isStale: boolean } {
  if (!module) {
    return { isDefault: false, isStale: false };
  }

  try {
    return module.getLauncherStatus();
  } catch {
    return { isDefault: false, isStale: false };
  }
}

export async function requestDefaultLauncher(): Promise<void> {
  if (!module) {
    return;
  }

  try {
    await module.requestDefaultLauncher();
  } catch (error) {
    console.warn('Unable to request the default launcher role', error);
  }
}

export function openHomeSettings(): void {
  if (!module) {
    return;
  }

  try {
    module.openHomeSettings();
  } catch (error) {
    console.warn('Unable to open Home settings', error);
  }
}

export function addListener<EventName extends keyof WorkspaceLauncherModuleEvents>(
  eventName: EventName,
  listener: WorkspaceLauncherModuleEvents[EventName]
): { remove(): void } {
  if (!module) {
    return { remove: () => {} };
  }

  return module.addListener(eventName, listener);
}
