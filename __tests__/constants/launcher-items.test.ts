import {
  getShortcutIdsForPackage,
  parseShortcutItemKey,
  shortcutItemKey,
  shortcutItemKeyFor,
} from '@/constants/launcher-items';

describe('launcher item keys', () => {
  it('round-trips a shortcut key and tolerates colons inside the shortcut id', () => {
    const key = shortcutItemKey('com.example.mail', 'compose:quick');

    expect(key).toBe('shortcut:com.example.mail:compose:quick');
    expect(
      shortcutItemKeyFor({ packageName: 'com.example.mail', shortcutId: 'compose:quick' })
    ).toBe(key);
    expect(parseShortcutItemKey(key)).toEqual({
      packageName: 'com.example.mail',
      shortcutId: 'compose:quick',
    });
  });

  it('returns null for app package names and malformed shortcut keys', () => {
    expect(parseShortcutItemKey('com.example.mail')).toBeNull();
    expect(parseShortcutItemKey('shortcut:')).toBeNull();
    expect(parseShortcutItemKey('shortcut:com.example.mail:')).toBeNull();
    expect(parseShortcutItemKey('shortcut::compose')).toBeNull();
  });

  it('collects only the shortcut ids belonging to a package', () => {
    const keys = [
      'com.example.mail',
      'shortcut:com.example.mail:compose',
      'shortcut:com.example.other:share',
      'shortcut:com.example.mail:inbox',
    ];

    expect([...getShortcutIdsForPackage(keys, 'com.example.mail')]).toEqual(['compose', 'inbox']);
    expect(getShortcutIdsForPackage(keys, null).size).toBe(0);
  });
});
