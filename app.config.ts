import type { ConfigContext, ExpoConfig } from 'expo/config';

const { readFileSync } = require('node:fs') as {
  readFileSync: (path: string, encoding: string) => string;
};
const { version: packageVersion } = require('./package.json') as { version: string };
const devTools = require('./scripts/dev-version.cjs') as {
  deriveDevVersionCode: (version: string) => number;
  formatDevVersion: (now?: Date) => string;
};
const profilePath = (require as unknown as { resolve: (request: string) => string }).resolve(
  './app.profiles.json'
);
const profiles = JSON.parse(readFileSync(profilePath, 'utf8')) as {
  production: {
    name: string;
    slug: string;
    scheme: string;
    androidPackage: string;
  };
  dev: {
    name: string;
    slug: string;
    scheme: string;
    androidPackage: string;
    version?: string;
  };
};
const generatedDevVersion = devTools.formatDevVersion();

const OTA_ORIGIN = 'https://app-ota.sanjayr-bit22.workers.dev';

// Production Android needs a monotonically increasing integer. Deriving it from the semver keeps
// the versionCode in step with the release tag instead of drifting as a hand-edited constant.
function deriveVersionCode(semver: string): number {
  const [major = 0, minor = 0, patch = 0] = semver
    .split('-')[0]
    .split('.')
    .map((part) => Number.parseInt(part, 10) || 0);
  return major * 10000 + minor * 100 + patch;
}

export default ({ config }: ConfigContext): ExpoConfig => {
  // APP_VARIANT=dev builds the side-by-side Numa Space Dev app; default is production.
  const isDev = process.env.APP_VARIANT === 'dev';
  const isLocalDev = process.env.EXPO_LOCAL_DEV === '1';
  const profile = isDev ? profiles.dev : profiles.production;
  const version = isDev ? profiles.dev.version?.trim() || generatedDevVersion : packageVersion;
  const versionCode = isDev ? devTools.deriveDevVersionCode(version) : deriveVersionCode(version);

  return {
    ...config,
    name: profile.name,
    slug: profile.slug,
    version,
    runtimeVersion: {
      policy: 'fingerprint',
    },
    updates: {
      enabled: true,
      url: `${OTA_ORIGIN}/${profile.slug}/manifest`,
      checkAutomatically: 'ON_LOAD',
      fallbackToCacheTimeout: 0,
      ...(isLocalDev
        ? {}
        : {
            codeSigningCertificate: './certs/certificate.pem',
            codeSigningMetadata: {
              keyid: 'main',
              alg: 'rsa-v1_5-sha256',
            },
          }),
    },
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme: profile.scheme,
    userInterfaceStyle: 'automatic',
    // Painted by the OS behind the React root. Match the light app surface here; the matching
    // night activityBackground is set in withLauncher so startup never flashes the wrong theme.
    backgroundColor: '#ffffff',
    platforms: ['android', 'web'],
    android: {
      package: profile.androidPackage,
      versionCode,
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
            image: './assets/images/splash-icon-dark.png',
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
  };
};
