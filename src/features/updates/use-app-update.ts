import { nativeApplicationVersion } from 'expo-application';
import * as Linking from 'expo-linking';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { isDemoMode } from '@/constants/demo';

import { fetchLatestRelease, isNewerVersion, type LatestRelease } from './github-release';
import type { AppUpdate } from './types';

const CHECK_INTERVAL_MS = 15 * 60 * 1000;
const FOREGROUND_CHECK_INTERVAL_MS = 60 * 60 * 1000;

function manifestVersion(update: Updates.UpdateInfo | undefined): string | undefined {
  const manifest = update?.manifest;
  if (!manifest || !('extra' in manifest)) {
    return undefined;
  }
  return manifest.extra?.expoClient?.version;
}

export function useAppUpdate() {
  const { availableUpdate, isUpdateAvailable, isUpdatePending } = Updates.useUpdates();
  const [latestRelease, setLatestRelease] = useState<LatestRelease | null>(null);
  const lastCheckRef = useRef(0);

  const checkRelease = useCallback(async () => {
    const release = await fetchLatestRelease();
    if (release) {
      setLatestRelease((current) =>
        current?.version === release.version && current.apkUrl === release.apkUrl
          ? current
          : release
      );
    }
  }, []);

  const checkForUpdates = useCallback(
    (force = false) => {
      if (isDemoMode) {
        return;
      }
      if (!force && Date.now() - lastCheckRef.current < CHECK_INTERVAL_MS) {
        return;
      }
      lastCheckRef.current = Date.now();
      Updates.checkForUpdateAsync().catch(() => {});
      void checkRelease();
    },
    [checkRelease]
  );

  useEffect(() => {
    if (isDemoMode) {
      return;
    }

    let interval: ReturnType<typeof setInterval> | null = null;

    const startInterval = () => {
      if (interval !== null) {
        return;
      }
      // Zero-server real-time is impossible, so one foreground-only hourly check is the
      // compromise. It is cleared on background and unmount so it never wakes the app.
      interval = setInterval(() => {
        checkForUpdates(true);
      }, FOREGROUND_CHECK_INTERVAL_MS);
    };

    const stopInterval = () => {
      if (interval !== null) {
        clearInterval(interval);
        interval = null;
      }
    };

    if (AppState.currentState === 'active') {
      checkForUpdates(true);
      startInterval();
    }

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkForUpdates();
        startInterval();
      } else {
        stopInterval();
      }
    });

    return () => {
      stopInterval();
      subscription.remove();
    };
  }, [checkForUpdates]);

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
    try {
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch {}
  }, []);

  const download = useCallback(async () => {
    if (!update?.url) {
      return;
    }
    try {
      await Linking.openURL(update.url);
    } catch {}
  }, [update]);

  return { update, restart, download };
}
