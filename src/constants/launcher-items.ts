export type ShortcutItem = {
  packageName: string;
  shortcutId: string;
  label: string;
};

const SHORTCUT_KEY_PREFIX = 'shortcut:';

export function shortcutItemKey(packageName: string, shortcutId: string): string {
  return `${SHORTCUT_KEY_PREFIX}${packageName}:${shortcutId}`;
}

export function shortcutItemKeyFor(
  shortcut: Pick<ShortcutItem, 'packageName' | 'shortcutId'>
): string {
  return shortcutItemKey(shortcut.packageName, shortcut.shortcutId);
}

export function parseShortcutItemKey(
  itemKey: string
): { packageName: string; shortcutId: string } | null {
  if (!itemKey.startsWith(SHORTCUT_KEY_PREFIX)) {
    return null;
  }
  const rest = itemKey.slice(SHORTCUT_KEY_PREFIX.length);
  const separator = rest.indexOf(':');
  if (separator <= 0 || separator === rest.length - 1) {
    return null;
  }
  return {
    packageName: rest.slice(0, separator),
    shortcutId: rest.slice(separator + 1),
  };
}

export function getShortcutIdsForPackage(
  itemKeys: readonly string[],
  packageName: string | null | undefined
): Set<string> {
  const result = new Set<string>();
  if (!packageName) {
    return result;
  }
  for (const itemKey of itemKeys) {
    const parsed = parseShortcutItemKey(itemKey);
    if (parsed?.packageName === packageName) {
      result.add(parsed.shortcutId);
    }
  }
  return result;
}
