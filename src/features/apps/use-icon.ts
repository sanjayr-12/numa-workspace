import { useSyncExternalStore } from 'react';

import { getIconSnapshot, subscribeIcon } from './icon-store';

export function useIconUri(packageName: string): string | undefined {
  return useSyncExternalStore(
    (listener) => subscribeIcon(packageName, listener),
    () => getIconSnapshot(packageName),
    () => undefined
  );
}
