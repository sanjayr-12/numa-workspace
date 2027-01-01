import { nativeApplicationVersion } from 'expo-application';
import * as Linking from 'expo-linking';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isDemoMode } from '@/features/preview/environment';

import { isDevBuild } from './app-version';
import { fetchLatestRelease, isNewerVersion, type LatestRelease } from './github-release';
import type { AppUpdate } from './types';

const FOREGROUND_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const RELEASE_FAILURE_BASE_MS = 60 * 1000;
const RELEASE_FAILURE_MAX_MS = FOREGROUND_CHECK_INTERVAL_MS;
const RELEASE_REQUEST_TIMEOUT_MS = 15 * 1000;

// Home can remount during onboarding. Share the check and its result across those mounts.
let releaseRequest: Promise<LatestRelease | null> | undefined;
let releaseRequestPending = false;
let activeReleaseCheckToken: object | undefined;
let releaseController: AbortController | undefined;
let releaseTimeout: ReturnType<typeof setTimeout> | undefined;
let nextCheckAt = 0;
let consecutiveReleaseFailures = 0;
let launchOtaCheckHandled = false;
let lastOtaCheckAt: number | null = null;

function releaseRetryDelay(failures: number): number {
  const exponent = Math.min(Math.max(failures - 1, 0), 10);
  return Math.min(RELEASE_FAILURE_BASE_MS * 2 ** exponent, RELEASE_FAILURE_MAX_MS);
}

function checkForOtaUpdate(now: number): void {
  if (!Updates.isEnabled) {
    return;
  }

  const skipLaunchCheck =
    !launchOtaCheckHandled &&
    Updates.checkAutomatically === Updates.UpdatesCheckAutomaticallyValue.ON_LOAD;
  launchOtaCheckHandled = true;
  if (skipLaunchCheck) {
    lastOtaCheckAt = now;
    return;
  }

  if (lastOtaCheckAt !== null && now - lastOtaCheckAt < FOREGROUND_CHECK_INTERVAL_MS) {
    return;
  }

  lastOtaCheckAt = now;
  void Updates.checkForUpdateAsync().catch(() => {});
}

function checkUpdates(now: number): {
  request: Promise<LatestRelease | null>;
  pending: boolean;
} {
  if (releaseRequest && (releaseRequestPending || now < nextCheckAt)) {
    return { request: releaseRequest, pending: releaseRequestPending };
  }

  checkForOtaUpdate(now);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), RELEASE_REQUEST_TIMEOUT_MS);
  const token = {};
  activeReleaseCheckToken = token;
  releaseRequestPending = true;
  releaseController = controller;
  releaseTimeout = timeout;

  const request = fetchLatestRelease(controller.signal).then((release) => {
    if (activeReleaseCheckToken !== token) {
      return release;
    }
    if (releaseTimeout === timeout) {
      clearTimeout(timeout);
      releaseTimeout = undefined;
    }
    if (releaseController === controller) {
      releaseController = undefined;
    }
    releaseRequestPending = false;
    if (release) {
      consecutiveReleaseFailures = 0;
      nextCheckAt = Date.now() + FOREGROUND_CHECK_INTERVAL_MS;
    } else {
      consecutiveReleaseFailures += 1;
      nextCheckAt = Date.now() + releaseRetryDelay(consecutiveReleaseFailures);
    }
    return release;
  });
  releaseRequest = request;
  return { request, pending: true };
}

function abortPendingReleaseCheck(): void {
  if (!releaseRequestPending) {
    return;
  }
  const controller = releaseController;
  const timeout = releaseTimeout;
  activeReleaseCheckToken = undefined;
  releaseRequestPending = false;
  releaseController = undefined;
  releaseTimeout = undefined;
  releaseRequest = undefined;
  nextCheckAt = 0;
  if (timeout !== undefined) {
    clearTimeout(timeout);
  }
  controller?.abort();
}

export function resetReleaseCheckStateForTests(): void {
  const controller = releaseController;
  const timeout = releaseTimeout;
  activeReleaseCheckToken = undefined;
  releaseRequestPending = false;
  releaseRequest = undefined;
  releaseController = undefined;
  releaseTimeout = undefined;
  nextCheckAt = 0;
  consecutiveReleaseFailures = 0;
  launchOtaCheckHandled = false;
  lastOtaCheckAt = null;
  if (timeout !== undefined) {
    clearTimeout(timeout);
  }
  controller?.abort();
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
    // Dev builds use their own OTA app slug; never offer a production APK download there.
    if (isDemoMode || isDevBuild()) {
      return;
    }

    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let observed: Promise<LatestRelease | null> | undefined;

    function clearTimer() {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
    }

    function armTimer() {
      clearTimer();
      if (!mounted || AppState.currentState !== 'active' || releaseRequestPending) {
        return;
      }
      timer = setTimeout(scheduleCheck, Math.max(0, nextCheckAt - Date.now()));
    }

    function scheduleCheck() {
      clearTimer();
      if (!mounted || AppState.currentState !== 'active') {
        return;
      }

      const check = checkUpdates(Date.now());
      if (check.request !== observed) {
        observed = check.request;
        void check.request.then((release) => {
          if (!mounted || observed !== check.request) {
            return;
          }
          if (release) {
            setLatestRelease((current) =>
              current?.version === release.version && current.apkUrl === release.apkUrl
                ? current
                : release
            );
          }
          armTimer();
        });
      }
      if (!check.pending) {
        armTimer();
      }
    }

    scheduleCheck();
    const subscription = AppState.addEventListener('change', scheduleCheck);
    return () => {
      mounted = false;
      clearTimer();
      subscription.remove();
      abortPendingReleaseCheck();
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
