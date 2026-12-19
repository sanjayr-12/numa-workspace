import { nativeApplicationVersion } from 'expo-application';
import * as Linking from 'expo-linking';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isDemoMode } from '@/constants/demo';

import { fetchLatestRelease, isNewerVersion, type LatestRelease } from './github-release';
import type { AppUpdate } from './types';

const FOREGROUND_CHECK_INTERVAL_MS = 60 * 60 * 1000;

// Home can remount during onboarding. Share the check and its result across those mounts.
let lastCheckAt = 0;
let releaseRequest: Promise<LatestRelease | null> | undefined;

function checkUpdates(now: number): Promise<LatestRelease | null> {
  const elapsed = now - lastCheckAt;
  if (releaseRequest && elapsed >= 0 && elapsed < FOREGROUND_CHECK_INTERVAL_MS) {
    return releaseRequest;
  }

  const checkedOnLaunch =
    !releaseRequest &&
    Updates.checkAutomatically === Updates.UpdatesCheckAutomaticallyValue.ON_LOAD;
  if (Updates.isEnabled && !checkedOnLaunch) {
    void Updates.checkForUpdateAsync().catch(() => {});
  }
  lastCheckAt = now;
  releaseRequest = fetchLatestRelease();
  return releaseRequest;
}

function manifestVersion(update: Updates.UpdateInfo | undefined): string | undefined {
  const manifest = update?.manifest;
  if (!manifest || !('extra' in manifest)) {
    return undefined;
  }
  return manifest.extra?.expoClient?.version;
}

export function useAppUpdate() {
  const {
    availableUpdate,
    isDownloading,
    isRestarting,
    isUpdateAvailable,
    isUpdatePending,
    downloadProgress,
  } = Updates.useUpdates();
  const [latestRelease, setLatestRelease] = useState<LatestRelease | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const restartInFlight = useRef(false);

  useEffect(() => {
    if (isDemoMode) {
      return;
    }

    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let observed: Promise<LatestRelease | null> | undefined;

    const scheduleCheck = () => {
      clearTimeout(timer);
      if (AppState.currentState !== 'active') {
        return;
      }

      const now = Date.now();
      const request = checkUpdates(now);
      if (request !== observed) {
        observed = request;
        void request.then((release) => {
          if (mounted && observed === request && release) {
            setLatestRelease((current) =>
              current?.version === release.version && current.apkUrl === release.apkUrl
                ? current
                : release
            );
          }
        });
      }
      timer = setTimeout(scheduleCheck, FOREGROUND_CHECK_INTERVAL_MS - (now - lastCheckAt));
    };

    scheduleCheck();
    const subscription = AppState.addEventListener('change', scheduleCheck);
    return () => {
      mounted = false;
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  const update = useMemo<AppUpdate | null>(() => {
    if (
      latestRelease &&
      nativeApplicationVersion &&
      isNewerVersion(latestRelease.version, nativeApplicationVersion)
    ) {
      return {
        kind: 'apk',
        version: latestRelease.version,
        url: latestRelease.apkUrl ?? latestRelease.releaseUrl,
      };
    }
    if (isUpdateAvailable || isUpdatePending) {
      return {
        kind: 'ota',
        version: manifestVersion(availableUpdate),
      };
    }
    return null;
  }, [availableUpdate, isUpdateAvailable, isUpdatePending, latestRelease]);

  const restart = useCallback(async () => {
    if (restartInFlight.current) {
      return;
    }
    restartInFlight.current = true;
    setIsApplying(true);
    try {
      if (!isUpdatePending) {
        await Updates.fetchUpdateAsync();
      }
      await Updates.reloadAsync();
    } catch (error) {
      console.warn('Unable to apply the update', error);
      restartInFlight.current = false;
      setIsApplying(false);
    }
  }, [isUpdatePending]);

  const download = useCallback(async () => {
    if (!update?.url) {
      return;
    }
    try {
      await Linking.openURL(update.url);
    } catch {}
  }, [update]);

  return {
    update,
    restart,
    download,
    isApplying,
    isDownloading,
    isRestarting,
    downloadProgress,
  };
}
