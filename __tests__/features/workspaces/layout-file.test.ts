import {
  LAYOUT_FILE_FORMAT,
  LAYOUT_FILE_NAME,
  LAYOUT_FILE_VERSION,
  MAX_LAYOUT_FILE_BYTES,
  buildLayoutFile,
  parseLayoutFile,
  serializeLayoutFile,
  type LayoutFileData,
} from '@/features/workspaces/layout-file';
import type { Workspace } from '@/features/workspaces/types';

function fileWith(layout: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    format: LAYOUT_FILE_FORMAT,
    version: LAYOUT_FILE_VERSION,
    layout,
    ...extra,
  });
}

const work: Workspace = {
  id: 'local-work-id',
  name: 'Work',
  icon: 'briefcase',
  sortOrder: 'az',
  appPackages: ['com.example.mail', 'com.example.slack', 'com.example.missing'],
  createdAt: 100,
};

describe('layout file build and parse', () => {
  it('round-trips the layout, order, sorts, shortcuts, and referenced labels', () => {
    const file = buildLayoutFile({
      homeApps: ['com.example.chat', 'shortcut:com.example.chat:compose'],
      homeSortOrder: 'za',
      homeWorkspaceSortOrder: 'recent',
      workspaces: [
        work,
        {
          ...work,
          id: 'second',
          name: 'Personal',
          icon: 'heart',
          sortOrder: 'custom',
          appPackages: ['shortcut:com.example.chat:compose'],
          createdAt: 200,
        },
      ],
      shortcutItems: [
        { packageName: 'com.example.chat', shortcutId: 'compose', label: 'Compose' },
        { packageName: 'com.example.unused', shortcutId: 'unused', label: 'Unused' },
      ],
      appLabels: new Map([
        ['com.example.chat', 'Chat'],
        ['com.example.mail', 'Mail'],
        ['com.example.slack', 'Slack'],
        ['com.example.other', 'Other'],
      ]),
      appVersion: '1.2.3',
      exportedAt: '2026-01-02T10:00:00.000Z',
    });

    expect(file).toEqual({
      format: 'numa-space-layout',
      version: 1,
      exportedAt: '2026-01-02T10:00:00.000Z',
      appVersion: '1.2.3',
      layout: {
        homeApps: ['com.example.chat', 'shortcut:com.example.chat:compose'],
        homeSortOrder: 'za',
        homeWorkspaceSortOrder: 'recent',
        workspaces: [
          {
            name: 'Work',
            icon: 'briefcase',
            sortOrder: 'az',
            createdAt: 100,
            apps: ['com.example.mail', 'com.example.slack', 'com.example.missing'],
          },
          {
            name: 'Personal',
            icon: 'heart',
            sortOrder: 'custom',
            createdAt: 200,
            apps: ['shortcut:com.example.chat:compose'],
          },
        ],
        shortcuts: [{ packageName: 'com.example.chat', shortcutId: 'compose', label: 'Compose' }],
        apps: [
          { packageName: 'com.example.chat', label: 'Chat' },
          { packageName: 'com.example.mail', label: 'Mail' },
          { packageName: 'com.example.slack', label: 'Slack' },
        ],
      },
    });
    expect(JSON.stringify(file)).not.toContain('local-work-id');

    const parsed = parseLayoutFile(serializeLayoutFile(file));
    expect(parsed).toEqual({ ok: true, file, warnings: [] });
  });

  it('accepts a minimal file with defaults, BOM, and unknown fields', () => {
    const text = `\uFEFF  ${JSON.stringify({
      format: 'numa-space-layout',
      version: 1,
      extra: { ignored: true },
      layout: {
        workspaces: [
          { name: '  Work  ', apps: ['com.example.mail'], icon: 'not-an-icon', sortOrder: 'nope' },
        ],
      },
    })} \n`;

    const parsed = parseLayoutFile(text);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.file.layout.homeApps).toEqual([]);
    expect(parsed.file.layout.homeSortOrder).toBe('custom');
    expect(parsed.file.layout.homeWorkspaceSortOrder).toBe('custom');
    expect(parsed.file.layout.workspaces).toEqual([
      { name: 'Work', icon: 'folder', sortOrder: 'custom', apps: ['com.example.mail'] },
    ]);
    expect(parsed.file.layout.shortcuts).toEqual([]);
    expect(parsed.file.layout.apps).toEqual([]);
    expect(parsed.warnings).toEqual(expect.arrayContaining(['defaulted-value']));
    expect(parsed.file).not.toHaveProperty('extra');
  });

  it('rejects malformed envelopes with specific reasons', () => {
    expect(parseLayoutFile('')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseLayoutFile('   ')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseLayoutFile('[')).toEqual({ ok: false, reason: 'not-json' });
    expect(parseLayoutFile('[]')).toEqual({ ok: false, reason: 'not-layout' });
    expect(parseLayoutFile('null')).toEqual({ ok: false, reason: 'not-layout' });
    expect(parseLayoutFile('"text"')).toEqual({ ok: false, reason: 'not-layout' });
    expect(parseLayoutFile(fileWith({}, { format: 'other' }))).toEqual({
      ok: false,
      reason: 'not-layout',
    });
    expect(parseLayoutFile(JSON.stringify({ format: LAYOUT_FILE_FORMAT, version: 1 }))).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(parseLayoutFile(fileWith({}, { version: 2 }))).toEqual({
      ok: false,
      reason: 'unsupported-version',
    });
    expect(parseLayoutFile(fileWith({}, { version: 0 }))).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(parseLayoutFile(fileWith({}, { version: 1.5 }))).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(parseLayoutFile(fileWith({ homeApps: 'nope' }))).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(parseLayoutFile(fileWith({ workspaces: {} }))).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(parseLayoutFile(fileWith({ homeApps: [], workspaces: [] }))).toEqual({
      ok: false,
      reason: 'empty',
    });
    expect(parseLayoutFile('x'.repeat(MAX_LAYOUT_FILE_BYTES + 1))).toEqual({
      ok: false,
      reason: 'too-large',
    });
  });

  it('drops duplicate, empty, and malformed app keys while preserving first order', () => {
    const parsed = parseLayoutFile(
      fileWith({
        homeApps: [
          '',
          'com.example.mail',
          'com.example.mail',
          'shortcut:',
          'shortcut:com.example.mail',
          'has space',
          'com.example.slack',
        ],
        workspaces: [],
      })
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.file.layout.homeApps).toEqual(['com.example.mail', 'com.example.slack']);
    expect(parsed.warnings).toEqual(expect.arrayContaining(['invalid-entry', 'duplicate-entry']));
  });

  it('handles shortcut metadata: keeps referenced keys, drops missing metadata, and supports colons', () => {
    const parsed = parseLayoutFile(
      fileWith({
        homeApps: [
          'shortcut:com.example.chat:compose',
          'shortcut:com.example.chat:extra:part',
          'shortcut:com.example.chat:missing',
        ],
        workspaces: [
          {
            name: 'Work',
            apps: ['shortcut:com.example.chat:compose'],
          },
        ],
        shortcuts: [
          { packageName: 'com.example.chat', shortcutId: 'compose', label: ' Compose ' },
          { packageName: 'com.example.chat', shortcutId: 'extra:part', label: 'Extra' },
          { packageName: 'com.example.chat', shortcutId: 'unreferenced', label: 'Unused' },
          { packageName: 'com.example.chat', shortcutId: 'compose', label: 'Duplicate' },
          { packageName: 'bad:package', shortcutId: 'x', label: 'Bad' },
          null,
        ],
      })
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.file.layout.homeApps).toEqual([
      'shortcut:com.example.chat:compose',
      'shortcut:com.example.chat:extra:part',
    ]);
    expect(parsed.file.layout.shortcuts).toEqual([
      { packageName: 'com.example.chat', shortcutId: 'compose', label: 'Compose' },
      { packageName: 'com.example.chat', shortcutId: 'extra:part', label: 'Extra' },
    ]);
    expect(parsed.warnings).toEqual(
      expect.arrayContaining(['missing-shortcut-metadata', 'duplicate-entry', 'invalid-entry'])
    );
  });

  it('skips invalid workspaces, normalizes values, and keeps referenced labels only', () => {
    const parsed = parseLayoutFile(
      fileWith({
        homeApps: ['com.example.mail'],
        workspaces: [
          null,
          { name: '', apps: [] },
          { name: 'Control\u0000Name', apps: [] },
          { name: 'x'.repeat(41), apps: [] },
          { name: 'No apps array' },
          { name: 'Valid', apps: ['com.example.mail'], createdAt: -5, icon: 'unknown' },
          { name: 'Other', apps: [], createdAt: 123, sortOrder: 'recent' },
        ],
        apps: [
          { packageName: 'com.example.mail', label: ' Mail ' },
          { packageName: 'com.example.unused', label: 'Unused' },
          { packageName: 'com.example.bad', label: '' },
          null,
        ],
      })
    );

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.file.layout.workspaces).toEqual([
      { name: 'Valid', icon: 'folder', sortOrder: 'custom', apps: ['com.example.mail'] },
      { name: 'Other', icon: 'folder', sortOrder: 'recent', createdAt: 123, apps: [] },
    ]);
    expect(parsed.file.layout.apps).toEqual([{ packageName: 'com.example.mail', label: 'Mail' }]);
    expect(parsed.warnings).toEqual(
      expect.arrayContaining(['workspace-skipped', 'invalid-entry', 'defaulted-value'])
    );
  });

  it('rejects over-limit item counts and prototype-pollution keys safely', () => {
    expect(
      parseLayoutFile(
        fileWith({
          homeApps: Array.from({ length: 1001 }, (_, index) => `com.example.app${index}`),
        })
      )
    ).toEqual({ ok: false, reason: 'too-large' });
    expect(
      parseLayoutFile(
        fileWith({
          workspaces: Array.from({ length: 101 }, (_, index) => ({
            name: `W${index}`,
            apps: [],
          })),
        })
      )
    ).toEqual({ ok: false, reason: 'too-large' });

    const polluted = JSON.parse(
      '{"format":"numa-space-layout","version":1,"__proto__":{"polluted":true},"layout":{"homeApps":["com.example.mail"],"__proto__":{"x":1},"homeSortOrder":"custom","homeWorkspaceSortOrder":"custom","workspaces":[]}}'
    );
    const parsed = parseLayoutFile(JSON.stringify(polluted));
    expect(parsed.ok).toBe(true);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    if (parsed.ok) {
      expect(Object.hasOwn(parsed.file.layout, '__proto__')).toBe(false);
      expect(Object.keys(parsed.file.layout)).not.toContain('polluted');
      expect(Object.getPrototypeOf(parsed.file.layout)).toBe(Object.prototype);
    }
  });

  it('never mutates the source layout and uses the fixed filename constant', () => {
    const homeApps = ['com.example.mail'];
    const shortcutItems = [
      { packageName: 'com.example.mail', shortcutId: 'compose', label: 'Compose' },
    ];
    const workspaces = [work];
    const file: LayoutFileData = buildLayoutFile({
      homeApps,
      homeSortOrder: 'custom',
      homeWorkspaceSortOrder: 'custom',
      workspaces,
      shortcutItems,
    });
    expect(homeApps).toEqual(['com.example.mail']);
    expect(workspaces[0]).toBe(work);
    expect(file.layout.workspaces[0]).not.toHaveProperty('id');
    expect(LAYOUT_FILE_NAME).toBe('numa-space-layout.json');
  });
});
