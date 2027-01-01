import type { ConfigContext } from 'expo/config';

import appConfig from '../../app.config';
import packageJson from '../../package.json';
import { Colors } from '@/constants/theme';

type SplashPluginConfig = {
  backgroundColor?: string;
  dark?: { backgroundColor?: string };
};

const context = { config: {} } as ConfigContext;
const originalVariant = process.env.APP_VARIANT;
const originalLocalDev = process.env.EXPO_LOCAL_DEV;

function renderConfig() {
  return appConfig(context);
}

describe('app config', () => {
  beforeEach(() => {
    delete process.env.APP_VARIANT;
    delete process.env.EXPO_LOCAL_DEV;
  });

  afterEach(() => {
    if (originalVariant === undefined) {
      delete process.env.APP_VARIANT;
    } else {
      process.env.APP_VARIANT = originalVariant;
    }
    if (originalLocalDev === undefined) {
      delete process.env.EXPO_LOCAL_DEV;
    } else {
      process.env.EXPO_LOCAL_DEV = originalLocalDev;
    }
  });

  it('keeps production identity and theme-matched startup colors', () => {
    delete process.env.APP_VARIANT;
    const config = renderConfig();

    expect(config.name).toBe('Numa Space');
    expect(config.slug).toBe('numa-space');
    expect(config.scheme).toBe('numaspace');
    expect(config.version).toBe(packageJson.version);
    const [major = 0, minor = 0, patch = 0] = packageJson.version.split('.').map(Number);
    expect(config.android?.versionCode).toBe(major * 10000 + minor * 100 + patch);
    expect(config.android?.package).toBe('com.numaspace.launcher');
    expect(config.updates?.url).toBe(
      'https://app-ota.sanjayr-bit22.workers.dev/numa-space/manifest'
    );
    expect(config.backgroundColor).toBe(Colors.light.background);
    expect(config.updates?.codeSigningCertificate).toBe('./certs/certificate.pem');
    expect(config.updates?.codeSigningMetadata).toEqual({
      keyid: 'main',
      alg: 'rsa-v1_5-sha256',
    });

    const splash = config.plugins?.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === 'expo-splash-screen'
    );
    expect(Array.isArray(splash)).toBe(true);
    if (!Array.isArray(splash)) {
      return;
    }
    const { backgroundColor, dark } = splash[1] as SplashPluginConfig;
    expect(backgroundColor).toBe(Colors.light.background);
    expect(dark?.backgroundColor).toBe(Colors.dark.background);
  });

  it('builds a separate side-by-side dev app when APP_VARIANT=dev', () => {
    process.env.APP_VARIANT = 'dev';
    const config = renderConfig();

    expect(config.name).toBe('Numa Space Dev');
    expect(config.slug).toBe('numa-space-dev');
    expect(config.scheme).toBe('numaspace-dev');
    expect(config.version).toMatch(/^\d{1,2}\.\d{1,2}\.\d{2}\.\d{4}$/);
    expect(config.android?.versionCode).toBeGreaterThan(0);
    expect(config.android?.package).toBe('com.numaspace.launcher.dev');
    expect(config.updates?.url).toBe(
      'https://app-ota.sanjayr-bit22.workers.dev/numa-space-dev/manifest'
    );
    expect(config.backgroundColor).toBe(Colors.light.background);
  });

  it('omits production OTA signing only for local development servers and builds', () => {
    delete process.env.APP_VARIANT;
    process.env.EXPO_LOCAL_DEV = '1';
    const config = renderConfig();

    expect(config.name).toBe('Numa Space');
    expect(config.android?.package).toBe('com.numaspace.launcher');
    expect(config.updates?.url).toBe(
      'https://app-ota.sanjayr-bit22.workers.dev/numa-space/manifest'
    );
    expect(config.updates?.codeSigningCertificate).toBeUndefined();
    expect(config.updates?.codeSigningMetadata).toBeUndefined();
  });
});
