import {
  createDraftWorkspace,
  hasSetupContent,
  isValidSetupLayout,
  removeDraftWorkspace,
  saveDraftWorkspace,
  setDraftHomeApps,
} from '@/features/workspaces/setup-draft';
import type { Workspace } from '@/features/workspaces/types';

const work: Workspace = {
  id: 'work',
  name: 'Work',
  icon: 'briefcase',
  sortOrder: 'custom',
  appPackages: ['com.example.mail'],
  createdAt: 1,
};

describe('setup draft validation', () => {
  it('accepts valid snapshots and rejects duplicate or malformed keys and IDs', () => {
    expect(isValidSetupLayout({ homeApps: ['com.example.home'], workspaces: [work] })).toBe(true);
    expect(isValidSetupLayout({ homeApps: [], workspaces: [] })).toBe(true);

    expect(isValidSetupLayout({ homeApps: ['same', 'same'], workspaces: [work] })).toBe(false);
    expect(
      isValidSetupLayout({ homeApps: [], workspaces: [work, { ...work, name: 'Personal' }] })
    ).toBe(false);
    expect(
      isValidSetupLayout({ homeApps: [], workspaces: [{ ...work, appPackages: ['a', 'a'] }] })
    ).toBe(false);
    expect(isValidSetupLayout({ homeApps: [], workspaces: [{ ...work, name: '' }] })).toBe(false);
    expect(isValidSetupLayout({ homeApps: [], workspaces: [{ ...work, name: ' Work ' }] })).toBe(
      false
    );
    expect(
      isValidSetupLayout({ homeApps: [], workspaces: [{ ...work, name: 'x'.repeat(41) }] })
    ).toBe(false);
    expect(
      isValidSetupLayout({
        homeApps: [],
        workspaces: [{ ...work, icon: 'unknown' as Workspace['icon'] }],
      })
    ).toBe(false);
    expect(
      isValidSetupLayout({
        homeApps: [],
        workspaces: [{ ...work, sortOrder: 'unknown' as Workspace['sortOrder'] }],
      })
    ).toBe(false);
  });
});

describe('setup draft editing', () => {
  it('changes Home apps locally, removes duplicates, and returns the same object on no-op', () => {
    const draft = { homeApps: ['a'], workspaces: [work] };

    expect(setDraftHomeApps(draft, ['a'])).toBe(draft);
    expect(setDraftHomeApps(draft, ['a', 'b', 'b', ''])).toEqual({
      homeApps: ['a', 'b'],
      workspaces: [work],
    });
  });

  it('adds and edits workspaces without mutating the original draft', () => {
    const draft = { homeApps: [], workspaces: [work] };
    const personal = { ...work, id: 'personal', name: 'Personal', appPackages: ['a', 'a', ''] };

    const added = saveDraftWorkspace(draft, personal);
    expect(added).not.toBe(draft);
    expect(draft.workspaces).toHaveLength(1);
    expect(added.workspaces[1]).toMatchObject({
      id: 'personal',
      name: 'Personal',
      appPackages: ['a'],
    });

    const edited = saveDraftWorkspace(added, {
      ...work,
      name: '  Studies  ',
      icon: 'book',
      appPackages: ['b'],
    });
    expect(edited.workspaces[0]).toMatchObject({
      id: 'work',
      name: 'Studies',
      icon: 'book',
      appPackages: ['b'],
    });
  });

  it('rejects blank or overlong names and removes only matching workspaces', () => {
    const draft = { homeApps: [], workspaces: [work] };
    expect(saveDraftWorkspace(draft, { ...work, name: '  ' })).toBe(draft);
    expect(saveDraftWorkspace(draft, { ...work, name: 'x'.repeat(41) })).toBe(draft);
    expect(removeDraftWorkspace(draft, 'missing')).toBe(draft);
    expect(removeDraftWorkspace(draft, 'work').workspaces).toEqual([]);
  });

  it('creates empty workspaces, trims their names, and reports setup content', () => {
    const workspace = createDraftWorkspace('  Social  ', 'message');
    expect(workspace).toMatchObject({
      name: 'Social',
      icon: 'message',
      sortOrder: 'custom',
      appPackages: [],
    });
    expect(workspace.id.length).toBeGreaterThan(0);
    expect(hasSetupContent({ homeApps: [], workspaces: [] })).toBe(false);
    expect(hasSetupContent({ homeApps: ['a'], workspaces: [] })).toBe(true);
    expect(hasSetupContent({ homeApps: [], workspaces: [work] })).toBe(true);
  });
});
