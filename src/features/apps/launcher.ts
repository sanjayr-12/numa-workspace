import { isDemoMode } from '@/constants/demo';
import NowPlayingWaveView from '@modules/numa-space/src/NowPlayingWaveView';
import WorkspaceClockView from '@modules/numa-space/src/WorkspaceClockView';
import WorkspaceLauncherModule from '@modules/numa-space/src/WorkspaceLauncherModule';
import type {
  AppShortcut,
  InstalledApp,
  LauncherStatus,
  WorkspaceLauncherModuleEvents,
  WorkspaceLauncherNativeModule,
} from '@modules/numa-space/src/WorkspaceLauncher.types';

import { createDemoLauncherModule } from './demo-module';

export type { AppShortcut, InstalledApp, LauncherStatus };

/**
 * The Kotlin module only exists in a development or release build. In Expo Go the demo module stands
 * in (see `constants/demo.ts`); `isDemoMode` already requires the native module to be missing, so a
 * dev client always gets the real one. Every call below degrades to a safe no-op when there is no
 * module, so the UI can render an honest state instead of crashing during the import graph.
 */
const module: WorkspaceLauncherNativeModule | null = isDemoMode
  ? createDemoLauncherModule()
  : WorkspaceLauncherModule;

export const isNativeAvailable = module !== null;
export const NativeClockView = isDemoMode ? null : WorkspaceClockView;
export const NativeNowPlayingWaveView = isDemoMode ? null : NowPlayingWaveView;

// Read on every Home press. Serving the last known value synchronously lets the banner paint
// immediately; the async refresh catches up a frame later.
let cachedStatus: LauncherStatus = { isDefault: true, isStale: false };

export function getCachedLauncherStatus(): LauncherStatus {
  return cachedStatus;
}

export async function refreshLauncherStatus(): Promise<LauncherStatus> {
  if (!module) {
    return cachedStatus;
  }

  try {
    cachedStatus = await module.getLauncherStatus();
  } catch (error) {
    console.warn('Unable to read the launcher status', error);
  }

  return cachedStatus;
}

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

export async function clearNativeIconCache(): Promise<void> {
  if (!module) {
    return;
  }

  try {
    await module.clearIconCache();
  } catch (error) {
    console.warn('Unable to clear the icon cache', error);
  }
}

export async function launchApp(
  packageName: string,
  activityName: string,
  sourceX?: number,
  sourceY?: number
): Promise<boolean> {
  if (!module) {
    return false;
  }

  try {
    return await module.launchApp(packageName, activityName, sourceX, sourceY);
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

export async function openSearch(): Promise<boolean> {
  if (!module) {
    return false;
  }

  try {
    return await module.openSearch();
  } catch (error) {
    console.warn('Unable to open search', error);
    return false;
  }
}

export async function openClock(): Promise<boolean> {
  if (!module) {
    return false;
  }

  try {
    return await module.openClock();
  } catch (error) {
    console.warn('Unable to open the clock', error);
    return false;
  }
}

export async function openAppInfo(packageName: string, activityName: string): Promise<boolean> {
  if (!module) {
    return false;
  }

  try {
    return await module.openAppInfo(packageName, activityName);
  } catch (error) {
    console.warn('Unable to open app info', packageName, error);
    return false;
  }
}

export async function getAppShortcuts(packageName: string): Promise<AppShortcut[]> {
  if (!module) {
    return [];
  }

  try {
    return await module.getAppShortcuts(packageName);
  } catch (error) {
    console.warn('Unable to read app shortcuts', packageName, error);
    return [];
  }
}

export async function startAppShortcut(packageName: string, shortcutId: string): Promise<boolean> {
  if (!module) {
    return false;
  }

  try {
    return await module.startAppShortcut(packageName, shortcutId);
  } catch (error) {
    console.warn('Unable to launch app shortcut', packageName, shortcutId, error);
    return false;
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

export async function openHomeSettings(): Promise<void> {
  if (!module) {
    return;
  }

  try {
    await module.openHomeSettings();
  } catch (error) {
    console.warn('Unable to open Home settings', error);
  }
}

export async function startNowPlaying(): Promise<void> {
  if (!module) {
    return;
  }

  try {
    await module.startNowPlaying();
  } catch (error) {
    console.warn('Unable to start now playing', error);
  }
}

export async function stopNowPlaying(): Promise<void> {
  if (!module) {
    return;
  }

  try {
    await module.stopNowPlaying();
  } catch (error) {
    console.warn('Unable to stop now playing', error);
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
