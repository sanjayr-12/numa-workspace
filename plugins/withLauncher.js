const {
  AndroidConfig,
  withAndroidColors,
  withAndroidColorsNight,
  withAndroidManifest,
  withAndroidStyles,
  withDangerousMod,
} = require('expo/config-plugins');
const path = require('path');
const fs = require('fs');

const MAIN_ACTION = 'android.intent.action.MAIN';
const LAUNCHER_CATEGORY = 'android.intent.category.LAUNCHER';
const STILL_IMAGE_CAMERA_ACTION = 'android.media.action.STILL_IMAGE_CAMERA';
const VIDEO_CAMERA_ACTION = 'android.media.action.VIDEO_CAMERA';
const DIAL_ACTION = 'android.intent.action.DIAL';
const GLOBAL_SEARCH_ACTION = 'android.search.action.GLOBAL_SEARCH';
const WEB_SEARCH_ACTION = 'android.intent.action.WEB_SEARCH';
const SHOW_ALARMS_ACTION = 'android.intent.action.SHOW_ALARMS';
const SHOW_TIMERS_ACTION = 'android.intent.action.SHOW_TIMERS';
const SET_ALARM_ACTION = 'android.intent.action.SET_ALARM';
const GOOGLE_SEARCH_PACKAGE = 'com.google.android.googlequicksearchbox';
const CLOCK_QUERY_PACKAGES = [
  'com.google.android.deskclock',
  'com.coloros.alarmclock',
  'com.oneplus.deskclock',
  'com.sec.android.app.clockpackage',
  'com.android.deskclock',
];
const HOME_CATEGORY = 'android.intent.category.HOME';
const DEFAULT_CATEGORY = 'android.intent.category.DEFAULT';

// This launcher only reads its own app list and writes icons into the app's internal cache
// directory, so it needs none of the sensitive permissions pulled in by its dependencies.
// React Native's debug manifest adds SYSTEM_ALERT_WINDOW for the dev overlay, and
// expo-file-system / expo-image add legacy external-storage reads for Glide. expo-updates declares
// ACCESS_NETWORK_STATE for its WIFI_ONLY check, but this app uses ON_LOAD. All are dropped from
// every variant so the shipped app requests nothing beyond the platform baseline.
const FORBIDDEN_PERMISSIONS = new Set([
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.MANAGE_EXTERNAL_STORAGE',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.VIBRATE',
]);

const LIGHT_BACKGROUND_COLOR = '#ffffff';
const DARK_BACKGROUND_COLOR = '#000000';

const LAUNCHER_ATTRIBUTES = {
  'android:launchMode': 'singleTask',
  'android:stateNotNeeded': 'true',
  'android:clearTaskOnLaunch': 'true',
  'android:excludeFromRecents': 'true',
  'android:windowSoftInputMode': 'adjustNothing',
};

function hasAction(intentFilter, name) {
  return (intentFilter.action ?? []).some((action) => action.$?.['android:name'] === name);
}

function hasCategory(intentFilter, name) {
  return (intentFilter.category ?? []).some((category) => category.$?.['android:name'] === name);
}

function findMainActivity(manifest) {
  const application = manifest.application?.[0];
  if (!application) {
    throw new Error('[withLauncher] AndroidManifest has no <application> element.');
  }

  const activity = (application.activity ?? []).find((candidate) =>
    (candidate['intent-filter'] ?? []).some(
      (intentFilter) =>
        hasAction(intentFilter, MAIN_ACTION) && hasCategory(intentFilter, LAUNCHER_CATEGORY)
    )
  );

  if (!activity) {
    throw new Error(
      '[withLauncher] Could not find a MAIN/LAUNCHER activity to promote to a Home activity.'
    );
  }

  return activity;
}

const REQUIRED_QUERY_INTENTS = [
  {
    action: [{ $: { 'android:name': MAIN_ACTION } }],
    category: [{ $: { 'android:name': LAUNCHER_CATEGORY } }],
  },
  {
    action: [{ $: { 'android:name': STILL_IMAGE_CAMERA_ACTION } }],
  },
  {
    action: [{ $: { 'android:name': VIDEO_CAMERA_ACTION } }],
  },
  {
    action: [{ $: { 'android:name': DIAL_ACTION } }],
  },
  {
    action: [{ $: { 'android:name': GLOBAL_SEARCH_ACTION } }],
  },
  {
    action: [{ $: { 'android:name': WEB_SEARCH_ACTION } }],
  },
  {
    action: [{ $: { 'android:name': SHOW_ALARMS_ACTION } }],
  },
  {
    action: [{ $: { 'android:name': SHOW_TIMERS_ACTION } }],
  },
  {
    action: [{ $: { 'android:name': SET_ALARM_ACTION } }],
  },
];

const REQUIRED_QUERY_PACKAGES = [GOOGLE_SEARCH_PACKAGE, ...CLOCK_QUERY_PACKAGES];

function matchesQueryIntent(existing, target) {
  const targetAction = target.action?.[0]?.$?.['android:name'];
  const targetCategory = target.category?.[0]?.$?.['android:name'];
  if (!hasAction(existing, targetAction)) {
    return false;
  }
  return targetCategory
    ? hasCategory(existing, targetCategory)
    : (existing.category ?? []).length === 0;
}

function addLauncherQueries(manifest) {
  if (!Array.isArray(manifest.queries)) {
    manifest.queries = [];
  }

  // <queries> may only appear once in a manifest, so append to the existing node
  // rather than emitting a sibling that would be schema-invalid.
  if (manifest.queries.length === 0) {
    manifest.queries.push({ intent: [] });
  }

  const existing = manifest.queries[0];
  existing.intent = existing.intent ?? [];

  for (const required of REQUIRED_QUERY_INTENTS) {
    const alreadyDeclared = manifest.queries.some((query) =>
      (query.intent ?? []).some((intent) => matchesQueryIntent(intent, required))
    );
    if (!alreadyDeclared) {
      existing.intent.push(required);
    }
  }

  existing.package = existing.package ?? [];
  for (const pkg of REQUIRED_QUERY_PACKAGES) {
    const hasPackage = manifest.queries.some((query) =>
      (query.package ?? []).some((entry) => entry.$?.['android:name'] === pkg)
    );
    if (!hasPackage) {
      existing.package.push({ $: { 'android:name': pkg } });
    }
  }
}

function addHomeIntentFilter(activity) {
  const intentFilters = activity['intent-filter'] ?? [];

  const launcherFilter = intentFilters.find(
    (intentFilter) =>
      hasAction(intentFilter, MAIN_ACTION) && hasCategory(intentFilter, LAUNCHER_CATEGORY)
  );

  if (!launcherFilter) {
    throw new Error('[withLauncher] Main activity is missing its MAIN/LAUNCHER intent filter.');
  }

  if (!Array.isArray(launcherFilter.category)) {
    launcherFilter.category = [];
  }

  if (!hasCategory(launcherFilter, HOME_CATEGORY)) {
    launcherFilter.category.push({ $: { 'android:name': HOME_CATEGORY } });
  }

  if (!hasCategory(launcherFilter, DEFAULT_CATEGORY)) {
    launcherFilter.category.push({ $: { 'android:name': DEFAULT_CATEGORY } });
  }

  activity['intent-filter'] = intentFilters;
}

function applyLauncherAttributes(activity) {
  activity.$ = { ...activity.$, ...LAUNCHER_ATTRIBUTES };
}

function stripForbiddenPermissions(manifest) {
  manifest.$ = manifest.$ ?? {};
  manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

  if (!Array.isArray(manifest['uses-permission'])) {
    manifest['uses-permission'] = [];
  }

  manifest['uses-permission'] = manifest['uses-permission'].filter(
    (permission) => !FORBIDDEN_PERMISSIONS.has(permission.$?.['android:name'])
  );

  // The merger only drops a dependency's permission when the app manifest removes it explicitly.
  for (const permission of FORBIDDEN_PERMISSIONS) {
    manifest['uses-permission'].push({
      $: {
        'android:name': permission,
        'tools:node': 'remove',
      },
    });
  }
}

// The debug manifest is generated by React Native, not by withAndroidManifest, so it is
// rewritten directly after prebuild to keep SYSTEM_ALERT_WINDOW out of every variant.
function stripForbiddenPermissionsFromXml(contents) {
  return contents.replace(/[ \t]*<uses-permission\b[^>]*\/>\r?\n?/g, (tag) => {
    const name = /(?:^|\s)android:name="([^"]*)"/.exec(tag)?.[1];
    return name && FORBIDDEN_PERMISSIONS.has(name) ? '' : tag;
  });
}

function stripForbiddenPermissionsFromVariantManifests(config) {
  return withDangerousMod(config, [
    'android',
    async (configWithMod) => {
      const manifestDir = path.join(configWithMod.modRequest.platformProjectRoot, 'app', 'src');

      const variants = ['debug', 'debugOptimized'];

      for (const variant of variants) {
        const manifestPath = path.join(manifestDir, variant, 'AndroidManifest.xml');
        if (!fs.existsSync(manifestPath)) {
          continue;
        }

        const contents = fs.readFileSync(manifestPath, 'utf8');
        const next = stripForbiddenPermissionsFromXml(contents);

        if (next !== contents) {
          fs.writeFileSync(manifestPath, next, 'utf8');
        }
      }

      return configWithMod;
    },
  ]);
}

function applySystemBarStyles(config) {
  return withAndroidStyles(config, (configWithStyles) => {
    configWithStyles.modResults = AndroidConfig.Styles.assignStylesValue(
      configWithStyles.modResults,
      {
        add: true,
        parent: AndroidConfig.Styles.getAppThemeGroup(),
        name: 'android:enforceNavigationBarContrast',
        value: 'false',
        targetApi: 'q',
      }
    );
    return configWithStyles;
  });
}

function applyBackgroundColors(config) {
  config = withAndroidColors(config, (configWithColors) => {
    configWithColors.modResults = AndroidConfig.Colors.assignColorValue(
      configWithColors.modResults,
      {
        name: 'activityBackground',
        value: LIGHT_BACKGROUND_COLOR,
      }
    );
    return configWithColors;
  });
  return withAndroidColorsNight(config, (configWithColors) => {
    configWithColors.modResults = AndroidConfig.Colors.assignColorValue(
      configWithColors.modResults,
      {
        name: 'activityBackground',
        value: DARK_BACKGROUND_COLOR,
      }
    );
    return configWithColors;
  });
}

/** @type {import('expo/config-plugins').ConfigPlugin} */
function withLauncher(config) {
  config = withAndroidManifest(config, (configWithManifest) => {
    const manifest = configWithManifest.modResults.manifest;

    addLauncherQueries(manifest);
    stripForbiddenPermissions(manifest);

    const activity = findMainActivity(manifest);
    addHomeIntentFilter(activity);
    applyLauncherAttributes(activity);

    return configWithManifest;
  });

  config = applySystemBarStyles(config);
  config = applyBackgroundColors(config);
  return stripForbiddenPermissionsFromVariantManifests(config);
}

module.exports = withLauncher;
module.exports.LAUNCHER_ATTRIBUTES = LAUNCHER_ATTRIBUTES;
module.exports.FORBIDDEN_PERMISSIONS = FORBIDDEN_PERMISSIONS;
