import type { ConfigContext, ExpoConfig } from 'expo/config';

const { version } = require('./package.json') as { version: string };

const OTA_ORIGIN = 'https://app-ota.sanjayr-bit22.workers.dev';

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
  name: 'Numa Space',
  slug: 'numa-space',
  version,
  runtimeVersion: {
    policy: 'fingerprint',
  },
  updates: {
    enabled: true,
    url: `${OTA_ORIGIN}/numa-space/manifest`,
    checkAutomatically: 'ON_LOAD',
    fallbackToCacheTimeout: 0,
    codeSigningCertificate: './certs/certificate.pem',
    codeSigningMetadata: {
      keyid: 'main',
      alg: 'rsa-v1_5-sha256',
    },
  },
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'numaspace',
  userInterfaceStyle: 'automatic',
  // Painted by the OS behind the React root. Match the light app surface here; the matching
  // night activityBackground is set in withLauncher so startup never flashes the wrong theme.
  backgroundColor: '#ffffff',
  platforms: ['android'],
  android: {
    package: 'com.numaspace.launcher',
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
    [
      'expo-font',
      {
        fonts: [
          './assets/fonts/OpenSans-Regular.ttf',
          './assets/fonts/OpenSans-Medium.ttf',
          './assets/fonts/OpenSans-SemiBold.ttf',
          './assets/fonts/OpenSans-Bold.ttf',
        ],
      },
    ],
    './plugins/withLauncher',
    [
      'expo-status-bar',
      {
        hidden: false,
      },
    ],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#ffffff',
        dark: {
          backgroundColor: '#000000',
        },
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
