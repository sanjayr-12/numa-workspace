import {
  buildShortcutItemMap,
  isLauncherItemAvailable,
  resolveLauncherItem,
  resolveLauncherItems,
  sortLauncherItems,
} from '@/features/apps/launcher-items';
import type { InstalledApp } from '@/features/apps/launcher';

const apps: InstalledApp[] = [
  {
    packageName: 'com.example.mail',
    activityName: 'com.example.mail.Main',
    label: 'Mail',
    isSystem: false,
  },
  {
    packageName: 'com.example.notes',
    activityName: 'com.example.notes.Main',
    label: 'Notes',
    isSystem: false,
  },
];

const appsByPackage = new Map(apps.map((app) => [app.packageName, app]));
const shortcutsByKey = buildShortcutItemMap([
  { packageName: 'com.example.mail', shortcutId: 'compose', label: 'Compose' },
  { packageName: 'com.example.notes', shortcutId: 'new', label: 'New note' },
]);

describe('launcher item resolution', () => {
  it('resolves apps and shortcuts with their display labels', () => {
    expect(resolveLauncherItem('com.example.mail', appsByPackage, shortcutsByKey, true)).toEqual({
      key: 'com.example.mail',
      packageName: 'com.example.mail',
      label: 'Mail',
      available: true,
    });
    expect(
      resolveLauncherItem('shortcut:com.example.mail:compose', appsByPackage, shortcutsByKey, true)
    ).toEqual({
      key: 'shortcut:com.example.mail:compose',
      packageName: 'com.example.mail',
      shortcutId: 'compose',
      label: 'Compose',
      available: true,
    });
  });

  it('drops unavailable items once the installed-app index is ready', () => {
    expect(
      resolveLauncherItem('com.example.missing', appsByPackage, shortcutsByKey, true)
    ).toBeNull();
    expect(
      resolveLauncherItem(
        'shortcut:com.example.missing:compose',
        appsByPackage,
        shortcutsByKey,
        true
      )
    ).toBeNull();
    expect(
      resolveLauncherItem('shortcut:com.example.mail:missing', appsByPackage, shortcutsByKey, true)
    ).toBeNull();
    expect(
      resolveLauncherItem('com.example.missing', appsByPackage, shortcutsByKey, false)
    ).toMatchObject({ label: null, available: false });
  });

  it('resolves and sorts mixed app and shortcut items by their labels', () => {
    const resolved = resolveLauncherItems(
      ['shortcut:com.example.notes:new', 'com.example.mail', 'shortcut:com.example.mail:compose'],
      appsByPackage,
      shortcutsByKey,
      true
    );

    expect(sortLauncherItems(resolved, 'az').map((item) => item.label)).toEqual([
      'Compose',
      'Mail',
      'New note',
    ]);
    expect(sortLauncherItems(resolved, 'za').map((item) => item.label)).toEqual([
      'New note',
      'Mail',
      'Compose',
    ]);
  });

  it('checks availability through both the parent package and shortcut metadata', () => {
    expect(isLauncherItemAvailable('com.example.mail', appsByPackage, shortcutsByKey)).toBe(true);
    expect(
      isLauncherItemAvailable('shortcut:com.example.mail:compose', appsByPackage, shortcutsByKey)
    ).toBe(true);
    expect(
      isLauncherItemAvailable('shortcut:com.example.mail:missing', appsByPackage, shortcutsByKey)
    ).toBe(false);
    expect(
      isLauncherItemAvailable('shortcut:com.example.missing:compose', appsByPackage, shortcutsByKey)
    ).toBe(false);
  });
});
