import type { ConfigContext } from 'expo/config';

import appConfig from '../../app.config';
import { Colors } from '@/constants/theme';

type SplashPluginConfig = {
  backgroundColor?: string;
  dark?: { backgroundColor?: string };
};

describe('startup colors', () => {
  const config = appConfig({ config: {} } as ConfigContext);

  it('matches the root background to the light theme surface', () => {
    expect(config.backgroundColor).toBe(Colors.light.background);
  });

  it('configures the splash screen for light and dark theme surfaces', () => {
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
});
