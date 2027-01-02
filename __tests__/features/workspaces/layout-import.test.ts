import {
  LAYOUT_FILE_FORMAT,
  LAYOUT_FILE_VERSION,
  type LayoutFileData,
} from '@/features/workspaces/layout-file';
import {
  isValidImportedLayout,
  prepareImportedLayout,
  summarizeImportedLayout,
} from '@/features/workspaces/layout-import';
import type { ImportedLayout } from '@/features/workspaces/types';

function makeFile(overrides: Partial<LayoutFileData['layout']> = {}): LayoutFileData {
  return {
    format: LAYOUT_FILE_FORMAT,
    version: LAYOUT_FILE_VERSION,
    layout: {
      homeApps: ['com.example.chat', 'com.example.missing'],
      homeSortOrder: 'za',
      homeWorkspaceSortOrder: 'recent',
      workspaces: [
        {
          name: 'Social',
          icon: 'message',
          sortOrder: 'az',
          createdAt: 200,
          apps: ['com.example.chat', 'shortcut:com.example.chat:compose'],
        },
        {
          name: 'Empty',
          icon: 'folder',
          sortOrder: 'custom',
          apps: [],
        },
      ],
      shortcuts: [
        { packageName: 'com.example.chat', shortcutId: 'compose', label: 'Compose' },
        { packageName: 'com.example.unused', shortcutId: 'unused', label: 'Unused' },
      ],
      apps: [
        { packageName: 'com.example.chat', label: 'Chat' },
        { packageName: 'com.example.missing', label: 'Missing App' },
      ],
      ...overrides,
    },
  };
}

describe('prepareImportedLayout', () => {
  it('generates fresh unique IDs, preserves order and timestamps, and prunes shortcuts', () => {
    const file = makeFile();
    const ids = ['same', 'same', 'work-2'];
    let index = 0;
    const layout = prepareImportedLayout(file, {
      createId: () => ids[index++] ?? 'extra',
      now: 1_000,
    });

    expect(layout.workspaces.map((workspace) => workspace.id)).toEqual(['same', 'work-2']);
    expect(layout.workspaces.map((workspace) => workspace.name)).toEqual(['Social', 'Empty']);
    expect(layout.workspaces[0]?.createdAt).toBe(200);
    expect(layout.workspaces[1]?.createdAt).toBe(999);
    expect(layout.homeApps).toEqual(['com.example.chat', 'com.example.missing']);
    expect(layout.homeSortOrder).toBe('za');
    expect(layout.homeWorkspaceSortOrder).toBe('recent');
    expect(layout.shortcutItems).toEqual([
      { packageName: 'com.example.chat', shortcutId: 'compose', label: 'Compose' },
    ]);
  });

  it('keeps a finite fallback ID even when the factory keeps colliding', () => {
    const file = makeFile({
      workspaces: [
        { name: 'One', icon: 'folder', sortOrder: 'custom', apps: [] },
        { name: 'Two', icon: 'folder', sortOrder: 'custom', apps: [] },
      ],
    });
    const layout = prepareImportedLayout(file, { createId: () => 'collision', now: 10 });

    expect(layout.workspaces[0]?.id).toBe('collision');
    expect(layout.workspaces[1]?.id).not.toBe(layout.workspaces[0]?.id);
    expect(layout.workspaces[1]?.id.length).toBeGreaterThan(0);
  });

  it('does not mutate the parsed file', () => {
    const file = makeFile();
    const original = JSON.stringify(file);
    const layout = prepareImportedLayout(file, { createId: () => 'id' });

    layout.homeApps.push('com.example.extra');
    layout.workspaces[0]?.appPackages.push('com.example.extra');

    expect(JSON.stringify(file)).toBe(original);
  });
});

describe('isValidImportedLayout', () => {
  const valid: ImportedLayout = {
    homeApps: ['com.example.chat'],
    homeSortOrder: 'custom',
    homeWorkspaceSortOrder: 'custom',
    workspaces: [
      {
        id: 'work',
        name: 'Work',
        icon: 'briefcase',
        sortOrder: 'custom',
        appPackages: ['com.example.chat', 'shortcut:com.example.chat:compose'],
        createdAt: 1,
      },
    ],
    shortcutItems: [{ packageName: 'com.example.chat', shortcutId: 'compose', label: 'Compose' }],
  };

  it('accepts a valid imported layout', () => {
    expect(isValidImportedLayout(valid)).toBe(true);
  });

  it('rejects invalid keys, sorts, workspaces, and shortcut metadata', () => {
    expect(isValidImportedLayout({ ...valid, homeApps: ['bad key'] })).toBe(false);
    expect(
      isValidImportedLayout({ ...valid, homeApps: ['com.example.chat', 'com.example.chat'] })
    ).toBe(false);
    expect(isValidImportedLayout({ ...valid, homeApps: ['shortcut:com.example.chat'] })).toBe(
      false
    );
    expect(isValidImportedLayout({ ...valid, homeApps: [], workspaces: [] })).toBe(false);
    expect(
      isValidImportedLayout({ ...valid, homeSortOrder: 'nope' as ImportedLayout['homeSortOrder'] })
    ).toBe(false);
    expect(
      isValidImportedLayout({
        ...valid,
        workspaces: [{ ...valid.workspaces[0]!, name: ' Work ' }],
      })
    ).toBe(false);
    expect(
      isValidImportedLayout({
        ...valid,
        workspaces: [
          { ...valid.workspaces[0]!, id: 'duplicate' },
          { ...valid.workspaces[0]!, id: 'duplicate' },
        ],
      })
    ).toBe(false);
    expect(isValidImportedLayout({ ...valid, shortcutItems: [] })).toBe(false);
    expect(
      isValidImportedLayout({
        ...valid,
        shortcutItems: [
          ...valid.shortcutItems,
          { packageName: 'com.example.other', shortcutId: 'x', label: 'X' },
        ],
      })
    ).toBe(false);
    expect(
      isValidImportedLayout({
        ...valid,
        shortcutItems: [{ packageName: 'com.example.chat', shortcutId: 'compose', label: ' A ' }],
      })
    ).toBe(false);
  });
});

describe('summarizeImportedLayout', () => {
  it('reports available and missing apps while preserving label priority', () => {
    const layout = prepareImportedLayout(makeFile(), { createId: () => 'id', now: 10 });
    const installed = new Map([['com.example.chat', { label: 'Chat Installed' }]]);

    const summary = summarizeImportedLayout(layout, installed, makeFile().layout.apps);

    expect(summary.home).toEqual({ total: 2, available: 1, labels: ['Chat Installed'] });
    expect(summary.workspaces[0]).toMatchObject({
      totalApps: 2,
      availableApps: 2,
      labels: ['Chat Installed', 'Compose'],
    });
    expect(summary.workspaces[1]).toMatchObject({
      totalApps: 0,
      availableApps: 0,
      labels: [],
    });
    expect(summary.totalApps).toBe(4);
    expect(summary.availableApps).toBe(3);
    expect(summary.missingApps).toBe(1);
  });

  it('requires both the parent app and shortcut metadata for shortcut availability', () => {
    const layout = prepareImportedLayout(makeFile(), { createId: () => 'id', now: 10 });
    const summary = summarizeImportedLayout(layout, new Map(), makeFile().layout.apps);

    expect(summary.availableApps).toBe(0);
    expect(summary.missingApps).toBe(4);
    expect(summary.home.labels).toEqual([]);
  });

  it('falls back to package names when no label exists', () => {
    const layout: ImportedLayout = {
      homeApps: ['com.example.unknown'],
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces: [],
      shortcutItems: [],
    };
    const summary = summarizeImportedLayout(
      layout,
      new Map([['com.example.unknown', { label: 'Unknown' }]])
    );

    expect(summary.home.labels).toEqual(['Unknown']);
    expect(summary.missingApps).toBe(0);
  });
});
