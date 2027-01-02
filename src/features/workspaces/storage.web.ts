const memory = new Map<string, string>();
const prefix = 'numaspace.preview.';

export const Storage = {
  getItemSync(key: string) {
    if (memory.has(key)) return memory.get(key) ?? null;
    try {
      return globalThis.localStorage?.getItem(prefix + key) ?? null;
    } catch {
      return null;
    }
  },
  setItemSync(key: string, value: string) {
    try {
      globalThis.localStorage.setItem(prefix + key, value);
      memory.delete(key);
    } catch {
      memory.set(key, value);
    }
  },
  async setItemAsync(key: string, value: string) {
    Storage.setItemSync(key, value);
  },
};
