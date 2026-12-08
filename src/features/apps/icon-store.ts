type Loader = (packageNames: string[], greyscale: boolean) => Promise<Record<string, string>>;

const MAX_CACHE_ENTRIES = 400;
// A scroll flurry mounts rows continuously; coalescing over a short window turns those into a
// single native call. The delay is invisible next to the decode time it saves.
const FLUSH_DELAY_MS = 100;

const cache = new Map<string, string>();
const pending = new Set<string>();
const queue = new Set<string>();
// Subscribers are keyed by package only, never by variant, so a variant switch keeps the
// existing listeners attached and simply re-resolves them.
const listeners = new Map<string, Set<() => void>>();

let loader: Loader | null = null;
let greyscaleVariant = true;
let scheduled = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function keyFor(packageName: string, greyscale: boolean): string {
  return `${greyscale ? 'g' : 'c'}:${packageName}`;
}

function remember(key: string, uri: string): void {
  cache.set(key, uri);

  // Insertion-order eviction. Icons are re-derivable from the native cache, so dropping the
  // oldest entries is safe and keeps memory bounded on devices with many apps.
  if (cache.size > MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next();
    if (!oldest.done) {
      cache.delete(oldest.value);
    }
  }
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

function scheduleFlush(): void {
  if (scheduled) {
    return;
  }
  scheduled = true;

  timer = setTimeout(async () => {
    scheduled = false;
    timer = null;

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
        remember(keyFor(packageName, requestedGreyscale), uri);
      }
    } catch (error) {
      console.warn('Unable to load app icons', error);
    }

    for (const packageName of batch) {
      pending.delete(keyFor(packageName, requestedGreyscale));
      notify(packageName);
    }
  }, FLUSH_DELAY_MS);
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
  // Clearing the queue without clearing `pending` stranded those keys, so the affected rows
  // never requested again and stayed iconless until a full cache clear.
  queue.clear();
  pending.clear();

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

export function invalidateIconsForPackages(packageNames: readonly string[]): void {
  for (const packageName of packageNames) {
    cache.delete(keyFor(packageName, true));
    cache.delete(keyFor(packageName, false));
    pending.delete(keyFor(packageName, true));
    pending.delete(keyFor(packageName, false));
    queue.delete(packageName);
    if (listeners.has(packageName)) {
      notify(packageName);
      requestIcon(packageName);
    }
  }
}

export function clearIconCache(): void {
  cache.clear();
  pending.clear();
  queue.clear();
  if (timer) {
    clearTimeout(timer);
    timer = null;
    scheduled = false;
  }
  for (const packageName of listeners.keys()) {
    notify(packageName);
  }
}
