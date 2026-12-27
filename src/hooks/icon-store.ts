type Loader = (packageNames: string[], greyscale: boolean) => Promise<Record<string, string>>;

const MAX_CACHE_ENTRIES = 400;
// A scroll flurry mounts rows continuously; coalescing over a short window turns those into a
// single native call. The delay is invisible next to the decode time it saves.
const FLUSH_DELAY_MS = 100;

const cache = new Map<string, string | null>();
const inFlight = new Map<string, symbol>();
const queue = new Set<string>();
// Subscribers are keyed by package only, never by variant, so a variant switch keeps the
// existing listeners attached and simply re-resolves them.
const listeners = new Map<string, Set<() => void>>();

let loader: Loader | null = null;
let greyscaleVariant = true;
let active = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function keyFor(packageName: string, greyscale: boolean): string {
  return `${greyscale ? 'g' : 'c'}:${packageName}`;
}

function touch(key: string): string | null | undefined {
  if (!cache.has(key)) {
    return undefined;
  }
  const entry = cache.get(key) ?? null;
  // Refresh the insertion order so frequently used icons survive eviction.
  cache.delete(key);
  cache.set(key, entry);
  return entry;
}

function remember(key: string, uri: string | null): void {
  cache.delete(key);
  cache.set(key, uri);

  // True LRU eviction. Icons are re-derivable from the native cache, so dropping the least
  // recently used entries is safe and keeps memory bounded on devices with many apps.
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

function cancelFlush(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

function scheduleFlush(): void {
  const load = loader;
  if (!active || !load || timer !== null || queue.size === 0) {
    return;
  }

  timer = setTimeout(async () => {
    timer = null;
    const batch = [...queue];
    queue.clear();
    const variant = greyscaleVariant;
    // A package can be invalidated and requested again while its old batch is decoding.
    const batchId = Symbol();
    for (const pkg of batch) {
      inFlight.set(keyFor(pkg, variant), batchId);
    }

    let result: Record<string, string> = {};
    try {
      result = await load(batch, variant);
    } catch (error) {
      console.warn('Unable to load app icons', error);
    }
    for (const pkg of batch) {
      const key = keyFor(pkg, variant);
      if (inFlight.get(key) !== batchId) {
        continue;
      }
      inFlight.delete(key);
      if (result[pkg]) {
        remember(key, result[pkg]);
        if (variant === greyscaleVariant) {
          notify(pkg);
        }
      } else {
        // Remember misses and failed batches too; package changes and explicit cache clears
        // invalidate these entries instead of retrying the bridge on every mount or scroll.
        remember(key, null);
      }
    }
  }, FLUSH_DELAY_MS);
}

export function setIconLoadingActive(next: boolean): void {
  active = next;
  if (active) {
    scheduleFlush();
  } else {
    cancelFlush();
  }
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
  cancelFlush();

  for (const packageName of listeners.keys()) {
    notify(packageName);
    requestIcon(packageName);
  }
}

function requestIcon(packageName: string): void {
  const key = keyFor(packageName, greyscaleVariant);
  if (cache.has(key)) {
    touch(key);
    return;
  }
  if (inFlight.has(key)) {
    return;
  }
  queue.add(packageName);
  scheduleFlush();
}

export function getIconSnapshot(packageName: string): string | undefined {
  return touch(keyFor(packageName, greyscaleVariant)) ?? undefined;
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
      queue.delete(packageName);
      if (queue.size === 0) {
        cancelFlush();
      }
    }
  };
}

export function invalidateIconsForPackages(packageNames: readonly string[]): void {
  for (const packageName of packageNames) {
    cache.delete(keyFor(packageName, true));
    cache.delete(keyFor(packageName, false));
    inFlight.delete(keyFor(packageName, true));
    inFlight.delete(keyFor(packageName, false));
    queue.delete(packageName);
    if (listeners.has(packageName)) {
      notify(packageName);
      requestIcon(packageName);
    }
  }
}

export function clearIconCache(): void {
  cache.clear();
  inFlight.clear();
  queue.clear();
  cancelFlush();
  for (const packageName of listeners.keys()) {
    notify(packageName);
    requestIcon(packageName);
  }
}
