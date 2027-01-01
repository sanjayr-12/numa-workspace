import { buildStarterSetup, hasStarterMatches } from '@/features/workspaces/starter-template';
import { DEMO_INSTALLED_APPS } from '@/features/preview/fixtures';
import type { AppCategory, InstalledApp } from '@modules/numa-space/src/WorkspaceLauncher.types';

function app(packageName: string, label: string, applicationCategory?: AppCategory): InstalledApp {
  return {
    packageName,
    activityName: `${packageName}.Main`,
    label,
    isSystem: false,
    applicationCategory,
  };
}

describe('starter template', () => {
  it('creates deterministic non-empty groups in fixed order with alphabetical apps', () => {
    const result = buildStarterSetup(
      [
        app('com.example.news-feed', 'News Feed', 'news'),
        app('com.example.social-z', 'Zeta Social', 'social'),
        app('com.example.audio', 'Audio Player', 'audio'),
        app('com.example.social-a', 'alpha Social', 'social'),
        app('com.example.work', 'Workplace', 'productivity'),
        app('com.example.game', 'A Game', 'game'),
        app('com.example.video', 'Video Player', 'video'),
      ],
      123
    );

    expect(result.homeApps).toEqual([]);
    expect(result.workspaces.map((workspace) => workspace.name)).toEqual([
      'Social',
      'Work',
      'Entertainment',
    ]);
    expect(result.workspaces.map((workspace) => workspace.id)).toEqual([
      'starter-social',
      'starter-work',
      'starter-entertainment',
    ]);
    expect(result.workspaces.map((workspace) => workspace.icon)).toEqual([
      'message',
      'briefcase',
      'music',
    ]);
    expect(result.workspaces.every((workspace) => workspace.createdAt === 123)).toBe(true);
    expect(result.workspaces.every((workspace) => workspace.sortOrder === 'custom')).toBe(true);
    expect(result.workspaces[0].appPackages).toEqual([
      'com.example.social-a',
      'com.example.social-z',
    ]);
    expect(result.workspaces[2].appPackages).toEqual([
      'com.example.game',
      'com.example.audio',
      'com.example.news-feed',
      'com.example.video',
    ]);
  });

  it('keeps each starter workspace to five apps in alphabetical order', () => {
    const result = buildStarterSetup([
      ...Array.from({ length: 7 }, (_, index) =>
        app(`com.example.social-${index + 1}`, `Social ${index + 1}`, 'social')
      ),
      ...Array.from({ length: 6 }, (_, index) =>
        app(`com.example.work-${index + 1}`, `Work ${index + 1}`, 'productivity')
      ),
    ]);

    expect(result.workspaces).toHaveLength(2);
    expect(result.workspaces[0].appPackages).toEqual([
      'com.example.social-1',
      'com.example.social-2',
      'com.example.social-3',
      'com.example.social-4',
      'com.example.social-5',
    ]);
    expect(result.workspaces[1].appPackages).toEqual([
      'com.example.work-1',
      'com.example.work-2',
      'com.example.work-3',
      'com.example.work-4',
      'com.example.work-5',
    ]);
  });

  it('omits groups with no matching apps and excludes unmatched categories', () => {
    const result = buildStarterSetup([
      app('com.example.photos', 'Photos', 'image'),
      app('com.example.map', 'Maps', 'maps'),
      app('com.example.a11y', 'Screen reader', 'accessibility'),
      app('com.example.unknown', 'Unknown'),
    ]);

    expect(result).toEqual({ homeApps: [], workspaces: [] });
    expect(hasStarterMatches([app('com.example.unknown', 'Unknown')])).toBe(false);
  });

  it('includes every group supported by the Expo Go demo fixtures', () => {
    const result = buildStarterSetup(DEMO_INSTALLED_APPS, 1);

    expect(result.homeApps).toEqual([]);
    expect(result.workspaces.map((workspace) => workspace.name)).toEqual([
      'Social',
      'Work',
      'Entertainment',
    ]);
    expect(result.workspaces.every((workspace) => workspace.appPackages.length > 0)).toBe(true);
    expect(result.workspaces.every((workspace) => workspace.appPackages.length <= 5)).toBe(true);
    expect(hasStarterMatches(DEMO_INSTALLED_APPS)).toBe(true);
    expect(result.workspaces[0].appPackages).toContain('com.numaspace.demo.gmail');
    expect(result.workspaces[1].appPackages).toContain('com.numaspace.demo.calendar');
    expect(result.workspaces[2].appPackages).toContain('com.numaspace.demo.music');
  });
});
