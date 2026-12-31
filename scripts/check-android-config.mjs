import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const androidMain = join(root, 'android', 'app', 'src', 'main');
const manifestPath = join(androidMain, 'AndroidManifest.xml');
const lightColorsPath = join(androidMain, 'res', 'values', 'colors.xml');
const nightColorsPath = join(androidMain, 'res', 'values-night', 'colors.xml');
const stylesPath = join(androidMain, 'res', 'values', 'styles.xml');

function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

function read(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    fail(`Missing ${path.replace(root + '/', '')}; run pnpm prebuild first.`);
  }
}

function readColors(xml) {
  const colors = {};
  for (const match of xml.matchAll(/<color\s+name="([^"]+)">([^<]+)<\/color>/g)) {
    colors[match[1]] = match[2].trim().toLowerCase();
  }
  return colors;
}

const manifest = read(manifestPath);
const permissions = [...manifest.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)]
  .map((match) => match[1])
  .filter((name) => !manifest.includes(`android:name="${name}" tools:node="remove"`));
const requiredPermission = 'android.permission.INTERNET';
if (!permissions.includes(requiredPermission)) {
  fail('Generated manifest is missing android.permission.INTERNET.');
}
const unexpected = [
  ...new Set(permissions.filter((name) => name.startsWith('android.permission.'))),
].filter((name) => name !== requiredPermission);
if (unexpected.length > 0) {
  fail(`Generated manifest declares permissions other than INTERNET: ${unexpected.join(', ')}`);
}

for (const variant of ['debug', 'debugOptimized']) {
  const variantManifestPath = join(androidMain, '..', variant, 'AndroidManifest.xml');
  if (!existsSync(variantManifestPath)) {
    continue;
  }
  const variantManifest = read(variantManifestPath);
  if (/<uses-permission\b/.test(variantManifest)) {
    fail(`${variant} manifest still declares a uses-permission entry.`);
  }
}

const lightColors = readColors(read(lightColorsPath));
const nightColors = readColors(read(nightColorsPath));
const expectedLight = { splashscreen_background: '#ffffff', activityBackground: '#ffffff' };
const expectedNight = { splashscreen_background: '#000000', activityBackground: '#000000' };

for (const [name, value] of Object.entries(expectedLight)) {
  if (lightColors[name] !== value) {
    fail(`values/colors.xml ${name} is ${lightColors[name] ?? 'missing'}; expected ${value}.`);
  }
}
for (const [name, value] of Object.entries(expectedNight)) {
  if (nightColors[name] !== value) {
    fail(
      `values-night/colors.xml ${name} is ${nightColors[name] ?? 'missing'}; expected ${value}.`
    );
  }
}

const styles = read(stylesPath);
if (!/name="android:windowBackground"[^>]*>@color\/activityBackground</.test(styles)) {
  fail('AppTheme windowBackground must reference @color/activityBackground.');
}
if (!/name="windowSplashScreenBackground"[^>]*>@color\/splashscreen_background</.test(styles)) {
  fail('Theme.App.SplashScreen must reference @color/splashscreen_background.');
}

console.log('Android config check passed: INTERNET-only manifest and theme-matched backgrounds.');
