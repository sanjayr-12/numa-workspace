type Loader = (packageNames: string[], greyscale: boolean) => Promise<Record<string, string>>;

const cache = new Map<string, string>();
const pending = new Set<string>();
const queue = new Set<string>();
// Subscribers are keyed by package only, never by variant, so a variant switch keeps the
// existing listeners attached and simply re-resolves them.
const listeners = new Map<string, Set<() => void>>();

let loader: Loader | null = null;
let greyscaleVariant = true;
let scheduled = false;

function keyFor(packageName: string, greyscale: boolean): string {
  return `${greyscale ? 'g' : 'c'}:${packageName}`;
}

function notify(packageName: string): void {
  const subscribers = listeners.get(packageName);
  if (!subscribers) {
    return;
  }
  for (const subscriber of subscribers) {
    subscriber();
  }
}

/**
 * Requests are coalesced onto the next tick: mounting a screen with many rows produces a single
 * native call rather than one per row.
 */
function scheduleFlush(): void {
  if (scheduled) {
    return;
  }
  scheduled = true;

  setTimeout(async () => {
    scheduled = false;

    const activeLoader = loader;
    if (!activeLoader) {
      // Children subscribe before the provider's effect installs the loader, so leave the queue
      // intact and retry once configureIconStore runs.
      return;
    }

    const batch = [...queue];
    queue.clear();
    if (batch.length === 0) {
      return;
    }

    const requestedGreyscale = greyscaleVariant;

    try {
      const result = await activeLoader(batch, requestedGreyscale);
      for (const [packageName, uri] of Object.entries(result)) {
        cache.set(keyFor(packageName, requestedGreyscale), uri);
      }
    } catch (error) {
      console.warn('Unable to load app icons', error);
    }

    for (const packageName of batch) {
      pending.delete(keyFor(packageName, requestedGreyscale));
      notify(packageName);
    }
  }, 0);
}

export function configureIconStore(next: Loader): void {
  loader = next;
  scheduleFlush();
}

export function setIconVariant(greyscale: boolean): void {
  if (greyscale === greyscaleVariant) {
    return;
  }
  greyscaleVariant = greyscale;
  queue.clear();

  for (const packageName of listeners.keys()) {
    notify(packageName);
    requestIcon(packageName);
  }
}

export function requestIcon(packageName: string): void {
  const key = keyFor(packageName, greyscaleVariant);
  if (cache.has(key) || pending.has(key)) {
    return;
  }
  pending.add(key);
  queue.add(packageName);
  scheduleFlush();
}

export function getIconSnapshot(packageName: string): string | undefined {
  return cache.get(keyFor(packageName, greyscaleVariant));
}

export function subscribeIcon(packageName: string, listener: () => void): () => void {
  let subscribers = listeners.get(packageName);
  if (!subscribers) {
    subscribers = new Set();
    listeners.set(packageName, subscribers);
  }
  subscribers.add(listener);

  requestIcon(packageName);

  return () => {
    const current = listeners.get(packageName);
    if (!current) {
      return;
    }
    current.delete(listener);
    if (current.size === 0) {
      listeners.delete(packageName);
    }
  };
}

export function clearIconCache(): void {
  cache.clear();
  pending.clear();
  queue.clear();
  for (const packageName of listeners.keys()) {
    notify(packageName);
  }
}
