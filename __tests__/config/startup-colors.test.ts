import type { ConfigContext } from 'expo/config';

import appConfig from '../../app.config';
import { Colors } from '@/constants/theme';

type SplashPluginConfig = {
  backgroundColor?: string;
  dark?: { backgroundColor?: string };
};

const context = { config: {} } as ConfigContext;
const originalVariant = process.env.APP_VARIANT;

function renderConfig() {
  return appConfig(context);
}

describe('app config', () => {
  afterEach(() => {
    if (originalVariant === undefined) {
      delete process.env.APP_VARIANT;
    } else {
      process.env.APP_VARIANT = originalVariant;
    }
  });

  it('keeps production identity and theme-matched startup colors', () => {
    delete process.env.APP_VARIANT;
    const config = renderConfig();

    expect(config.name).toBe('Numa Space');
    expect(config.slug).toBe('numa-space');
    expect(config.scheme).toBe('numaspace');
    expect(config.android?.package).toBe('com.numaspace.launcher');
    expect(config.updates?.url).toBe(
      'https://app-ota.sanjayr-bit22.workers.dev/numa-space/manifest'
    );
    expect(config.backgroundColor).toBe(Colors.light.background);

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
    expect(config.android?.package).toBe('com.numaspace.launcher.dev');
    expect(config.updates?.url).toBe(
      'https://app-ota.sanjayr-bit22.workers.dev/numa-space-dev/manifest'
    );
    expect(config.backgroundColor).toBe(Colors.light.background);
  });
});
