import { useCallback, useSyncExternalStore } from 'react';

import { getIconSnapshot, subscribeIcon } from './icon-store';

function subscribeNothing(): () => void {
  return () => {};
}

function readNothing(): undefined {
  return undefined;
}

/**
 * Pass `null` to opt out entirely — no subscription, no native icon request.
 */
export function useIconUri(packageName: string | null): string | undefined {
  // Stable identity: a fresh closure per render made useSyncExternalStore tear down and
  // re-subscribe on every render, re-queueing the icon each time.
  const subscribe = useCallback(
    (listener: () => void) => subscribeIcon(packageName ?? '', listener),
    [packageName]
  );

  const getSnapshot = useCallback(
    () => (packageName === null ? undefined : getIconSnapshot(packageName)),
    [packageName]
  );

  return useSyncExternalStore(
    packageName === null ? subscribeNothing : subscribe,
    getSnapshot,
    readNothing
  );
}
