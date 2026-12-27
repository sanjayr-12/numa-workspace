import type * as IconStoreModule from '@/hooks/icon-store';

type IconStore = typeof IconStoreModule;

let store: IconStore;

async function flushIconQueue(): Promise<void> {
  await jest.advanceTimersByTimeAsync(100);
  await Promise.resolve();
}

describe('icon store', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetModules();
    store = jest.requireActual<IconStore>('@/hooks/icon-store');
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('negative-caches missing icons and clears the entry on invalidation', async () => {
    const loader = jest
      .fn<Promise<Record<string, string>>, [string[], boolean]>()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ 'com.missing': 'file://missing.png' });
    const notify = jest.fn();
    store.configureIconStore(loader);
    store.setIconLoadingActive(true);

    const unsubscribe = store.subscribeIcon('com.missing', notify);
    expect(loader).not.toHaveBeenCalled();
    await flushIconQueue();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledWith(['com.missing'], true);
    expect(store.getIconSnapshot('com.missing')).toBeUndefined();
    expect(notify).not.toHaveBeenCalled();

    unsubscribe();
    const subscribeAgain = store.subscribeIcon('com.missing', notify);
    await flushIconQueue();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);

    store.invalidateIconsForPackages(['com.missing']);
    expect(notify).toHaveBeenCalledTimes(1);
    await flushIconQueue();
    expect(loader).toHaveBeenCalledTimes(2);
    expect(store.getIconSnapshot('com.missing')).toBe('file://missing.png');
    expect(notify).toHaveBeenCalledTimes(2);
    subscribeAgain();
  });

  it('negative-caches failed batches until the icon cache is cleared', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const loader = jest.fn(async () => {
      throw new Error('bridge unavailable');
    });
    store.configureIconStore(loader);
    store.setIconLoadingActive(true);

    const unsubscribe = store.subscribeIcon('com.broken', jest.fn());
    await flushIconQueue();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);

    unsubscribe();
    const subscribeAgain = store.subscribeIcon('com.broken', jest.fn());
    await flushIconQueue();
    expect(loader).toHaveBeenCalledTimes(1);

    store.clearIconCache();
    await flushIconQueue();
    expect(loader).toHaveBeenCalledTimes(2);
    subscribeAgain();
  });

  it('keeps negative entries per variant so switching variants can still load icons', async () => {
    const loader = jest.fn(
      async (_packages: string[], greyscale: boolean): Promise<Record<string, string>> =>
        greyscale ? {} : { 'com.example.app': 'file://colour.png' }
    );
    store.configureIconStore(loader);
    store.setIconLoadingActive(true);

    const unsubscribe = store.subscribeIcon('com.example.app', jest.fn());
    await flushIconQueue();
    expect(loader).toHaveBeenLastCalledWith(['com.example.app'], true);
    expect(store.getIconSnapshot('com.example.app')).toBeUndefined();

    store.setIconVariant(false);
    await flushIconQueue();
    expect(loader).toHaveBeenLastCalledWith(['com.example.app'], false);
    expect(store.getIconSnapshot('com.example.app')).toBe('file://colour.png');
    unsubscribe();
  });

  it('refreshes recency on cache hits so the least recently used icon is evicted', async () => {
    const packages = Array.from({ length: 401 }, (_, index) => `com.example.${index}`);
    const loader = jest.fn(async (names: string[]) =>
      Object.fromEntries(names.map((name) => [name, `file://${name}.png`]))
    );
    store.configureIconStore(loader);
    store.setIconLoadingActive(true);

    const unsubscribes = packages.map((name) => store.subscribeIcon(name, jest.fn()));
    await flushIconQueue();
    expect(loader).toHaveBeenCalledTimes(1);
    expect(store.getIconSnapshot('com.example.0')).toBeUndefined();
    expect(store.getIconSnapshot('com.example.1')).toBe('file://com.example.1.png');

    const unsubscribeNext = store.subscribeIcon('com.example.401', jest.fn());
    await flushIconQueue();
    expect(loader).toHaveBeenLastCalledWith(['com.example.401'], true);
    expect(store.getIconSnapshot('com.example.2')).toBeUndefined();
    expect(store.getIconSnapshot('com.example.1')).toBe('file://com.example.1.png');
    expect(store.getIconSnapshot('com.example.401')).toBe('file://com.example.401.png');

    unsubscribeNext();
    for (const unsubscribe of unsubscribes) {
      unsubscribe();
    }
  });
});
