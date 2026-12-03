import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Mini Workspace',
  slug: 'mini-workspace',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'miniworkspace',
  userInterfaceStyle: 'automatic',
  platforms: ['android'],
  android: {
    package: 'com.miniworkspace.launcher',
    adaptiveIcon: {
      backgroundColor: '#101012',
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-sqlite',
    './plugins/withLauncher',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#101012',
        image: './assets/images/splash-icon.png',
        imageWidth: 120,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
});
