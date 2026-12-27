import { getAppVersion, isDevVariantSlug, resolveAppVersion } from '@/features/updates/app-version';

jest.mock('expo-application', () => ({
  nativeApplicationVersion: '1.10.0',
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: { version: '1.11.0' },
    executionEnvironment: 'standalone',
  },
  ExecutionEnvironment: {
    StoreClient: 'storeClient',
    Standalone: 'standalone',
  },
}));

describe('resolveAppVersion', () => {
  it('prefers the current Expo config version over the native binary version', () => {
    expect(resolveAppVersion('1.11.0', '1.10.0', true)).toBe('1.11.0');
  });

  it('falls back to the native version when the config version is missing', () => {
    expect(resolveAppVersion(undefined, '1.10.0', true)).toBe('1.10.0');
    expect(resolveAppVersion('  ', '1.10.0', true)).toBe('1.10.0');
  });

  it('does not show the host app version when native fallback is disabled', () => {
    expect(resolveAppVersion(undefined, '1.10.0', false)).toBe('Unknown');
  });

  it('trims configured values and returns Unknown when no version exists', () => {
    expect(resolveAppVersion(' 1.11.0 ', '1.10.0', true)).toBe('1.11.0');
    expect(resolveAppVersion(null, null, true)).toBe('Unknown');
  });
});

describe('getAppVersion', () => {
  it('reads the version from the Expo runtime config', () => {
    expect(getAppVersion()).toBe('1.11.0');
  });
});

describe('isDevVariantSlug', () => {
  it('recognizes only the dev app slug', () => {
    expect(isDevVariantSlug('numa-space-dev')).toBe(true);
    expect(isDevVariantSlug('numa-space')).toBe(false);
    expect(isDevVariantSlug(null)).toBe(false);
    expect(isDevVariantSlug(undefined)).toBe(false);
  });
});
