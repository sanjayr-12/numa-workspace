import { isRunningInExpoGo } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Image } from 'react-native';

import { DEFAULT_SORT_ORDER, type SortOrder } from '@/constants/sort';
import {
  getWorkspaceIconOption,
  WORKSPACE_ICONS,
  type WorkspaceIconId,
} from '@/constants/workspace-icons';
import WorkspaceLauncherModule from '@modules/numa-space/src/WorkspaceLauncherModule';
import type {
  AppCategory,
  AppShortcut,
  InstalledApp,
} from '@modules/numa-space/src/WorkspaceLauncher.types';

/**
 * Expo Go contains no Kotlin module, so the launcher has no apps to show. These fixtures stand in for
 * the device only in that case. `isRunningInExpoGo()` is Expo's direct container check (`StoreClient`
 * is kept as a fallback in case an older or customized client omits the module), and checking
 * `WorkspaceLauncherModule == null` ensures a dev client or native build never enters demo mode.
 * `__DEV__` is first so a release build folds the branch away.
 */
const isExpoGoClient =
  isRunningInExpoGo() || Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export const isDemoMode = __DEV__ && isExpoGoClient && WorkspaceLauncherModule == null;

const PACKAGE_PREFIX = 'com.numaspace.demo.';

export function demoPackage(slug: string): string {
  return `${PACKAGE_PREFIX}${slug}`;
}

function demoApp(
  slug: string,
  label: string,
  applicationCategory: AppCategory,
  isSystem = false
): InstalledApp {
  const packageName = demoPackage(slug);
  return {
    packageName,
    activityName: `${packageName}.MainActivity`,
    label,
    isSystem,
    applicationCategory,
  };
}

export const DEMO_INSTALLED_APPS: readonly InstalledApp[] = [
  demoApp('gmail', 'Gmail', 'social'),
  demoApp('outlook', 'Outlook', 'social'),
  demoApp('slack', 'Slack', 'social'),
  demoApp('notion', 'Notion', 'productivity'),
  demoApp('calendar', 'Calendar', 'productivity'),
  demoApp('drive', 'Drive', 'productivity'),
  demoApp('figma', 'Figma', 'productivity'),
  demoApp('terminal', 'Terminal', 'productivity'),
  demoApp('keep', 'Keep', 'productivity'),
  demoApp('meet', 'Meet', 'social'),
  demoApp('linear', 'Linear', 'productivity'),
  demoApp('docs', 'Docs', 'productivity'),
  demoApp('sheets', 'Sheets', 'productivity'),
  demoApp('slides', 'Slides', 'productivity'),
  demoApp('photos', 'Photos', 'image'),
  demoApp('maps', 'Maps', 'maps'),
  demoApp('music', 'Music', 'audio'),
  demoApp('podcasts', 'Podcasts', 'audio'),
  demoApp('camera', 'Camera', 'image', true),
  demoApp('phone', 'Phone', 'social', true),
  demoApp('messages', 'Messages', 'social'),
  demoApp('clock', 'Clock', 'productivity', true),
  demoApp('calculator', 'Calculator', 'productivity', true),
  demoApp('files', 'Files', 'productivity'),
  demoApp('bank', 'Bank', 'productivity'),
  demoApp('wallet', 'Wallet', 'productivity'),
  demoApp('notes', 'Notes', 'productivity'),
  demoApp('reader', 'Reader', 'news'),
  demoApp('translate', 'Translate', 'productivity'),
  demoApp('weather', 'Weather', 'news'),
  demoApp('backgammon', 'Backgammon', 'game'),
  demoApp('stream', 'Stream', 'video'),
];

export const DEMO_HOME_APPS: readonly string[] = [
  'gmail',
  'slack',
  'notion',
  'calendar',
  'messages',
  'photos',
].map(demoPackage);

export type DemoWorkspace = {
  id: string;
  name: string;
  icon: WorkspaceIconId;
  sortOrder: SortOrder;
  appPackages: string[];
  createdAt: number;
};

// Five folders puts Home in the three-column layout, which is the state that needs eyeballing most.
export const DEMO_WORKSPACES: readonly DemoWorkspace[] = [
  {
    id: 'demo-work',
    name: 'Work',
    icon: 'briefcase',
    sortOrder: DEFAULT_SORT_ORDER,
    appPackages: ['gmail', 'outlook', 'slack', 'calendar', 'meet', 'linear'].map(demoPackage),
    createdAt: 1_700_000_000_000,
  },
  {
    id: 'demo-productivity',
    name: 'Productivity',
    icon: 'check',
    sortOrder: DEFAULT_SORT_ORDER,
    appPackages: ['notion', 'docs', 'sheets', 'files'].map(demoPackage),
    createdAt: 1_700_000_001_000,
  },
  {
    id: 'demo-learning',
    name: 'Learning',
    icon: 'book',
    sortOrder: DEFAULT_SORT_ORDER,
    appPackages: ['reader', 'translate', 'podcasts'].map(demoPackage),
    createdAt: 1_700_000_002_000,
  },
  {
    id: 'demo-personal',
    name: 'Personal',
    icon: 'heart',
    sortOrder: DEFAULT_SORT_ORDER,
    // 'removed' is deliberately not in DEMO_INSTALLED_APPS, so the folder shows the unavailable-app
    // states (tertiary label, "not installed" note in manage, ghost retention in the picker).
    appPackages: ['messages', 'photos', 'music', 'wallet', 'removed'].map(demoPackage),
    createdAt: 1_700_000_003_000,
  },
  {
    id: 'demo-focus',
    name: 'Focus',
    icon: 'clock',
    sortOrder: DEFAULT_SORT_ORDER,
    appPackages: ['notion', 'terminal', 'calendar'].map(demoPackage),
    createdAt: 1_700_000_004_000,
  },
];

export const DEMO_SHORTCUTS: Record<string, AppShortcut[]> = {
  [demoPackage('gmail')]: [
    { id: 'gmail-compose', packageName: demoPackage('gmail'), label: 'Compose' },
    { id: 'gmail-inbox', packageName: demoPackage('gmail'), label: 'Inbox' },
  ],
  [demoPackage('slack')]: [
    { id: 'slack-new-message', packageName: demoPackage('slack'), label: 'New message' },
  ],
};

// Real app icons belong to the device, so demo rows borrow the bundled monochrome glyphs. That still
// exercises the icon store, the 28px row layout, and the greyscale variant split. Resolved lazily on
// demand in demo mode so module evaluation never triggers early native asset calls.
let iconUriByPackage: Map<string, string> | null = null;

function resolveDemoIconUris(): Map<string, string> {
  const resolved = new Map<string, string>();
  if (!isDemoMode || typeof Image.resolveAssetSource !== 'function') {
    return resolved;
  }

  for (const [index, app] of DEMO_INSTALLED_APPS.entries()) {
    const option = getWorkspaceIconOption(WORKSPACE_ICONS[index % WORKSPACE_ICONS.length]?.id);
    try {
      const uri = Image.resolveAssetSource(option.source as number)?.uri;
      if (uri) {
        resolved.set(app.packageName, uri);
      }
    } catch {
      // Skip unresolvable assets rather than failing the preview.
    }
  }
  return resolved;
}

export function demoIconUri(packageName: string): string | null {
  iconUriByPackage ??= resolveDemoIconUris();
  return iconUriByPackage.get(packageName) ?? null;
}
