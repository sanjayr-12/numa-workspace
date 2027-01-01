import { Storage } from '@/features/workspaces/storage.web';

describe('web preview persistence', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  afterEach(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });

  it('keeps browser keys separate from other apps on localhost', () => {
    const entries = new Map([['layout', 'unrelated']]);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => entries.get(key),
        setItem: (key: string, value: string) => entries.set(key, value),
      },
    });
    expect(Storage.getItemSync('layout')).toBeNull();
    Storage.setItemSync('layout', 'preview');
    expect(Storage.getItemSync('layout')).toBe('preview');
    expect(entries.get('layout')).toBe('unrelated');
    expect(entries.get('numaspace.preview.layout')).toBe('preview');
  });

  it('retains edits in memory when browser storage is denied', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked');
      },
    });
    expect(Storage.getItemSync('blocked')).toBeNull();
    Storage.setItemSync('blocked', 'draft');
    expect(Storage.getItemSync('blocked')).toBe('draft');
  });
});
