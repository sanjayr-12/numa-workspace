import type { ConfigContext, ExpoConfig } from 'expo/config';

const { version } = require('./package.json') as { version: string };

// Android needs a monotonically increasing integer. Deriving it from the semver keeps the
// versionCode in step with the release tag instead of drifting as a hand-edited constant.
function deriveVersionCode(semver: string): number {
  const [major = 0, minor = 0, patch = 0] = semver
    .split('-')[0]
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
  return major * 10000 + minor * 100 + patch;
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Mini Workspace',
  slug: 'mini-workspace',
  version,
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'miniworkspace',
  userInterfaceStyle: 'automatic',
  platforms: ['android'],
  android: {
    package: 'com.miniworkspace.launcher',
    versionCode: deriveVersionCode(version),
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
