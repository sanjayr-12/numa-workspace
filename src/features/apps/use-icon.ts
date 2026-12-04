import { useSyncExternalStore } from 'react';

import { getIconSnapshot, subscribeIcon } from './icon-store';

function subscribeNothing(): () => void {
  return () => {};
}

function readNothing(): undefined {
  return undefined;
}

/** Pass `null` to opt out entirely — no subscription, no native icon request. */
export function useIconUri(packageName: string | null): string | undefined {
  return useSyncExternalStore(
    packageName === null
      ? subscribeNothing
      : (listener) => subscribeIcon(packageName, listener),
    packageName === null ? readNothing : () => getIconSnapshot(packageName),
    () => undefined
  );
}
