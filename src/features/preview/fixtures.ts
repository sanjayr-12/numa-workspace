import { DEFAULT_SORT_ORDER } from '@/constants/sort';
import type { Workspace } from '@/features/workspaces/types';
import type {
  AppCategory,
  AppShortcut,
  InstalledApp,
} from '@modules/numa-space/src/WorkspaceLauncher.types';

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

// Five folders puts Home in the three-column layout, which is the state that needs eyeballing most.
export const DEMO_WORKSPACES: readonly Workspace[] = [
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
