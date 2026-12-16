import { sortPackages, sortWorkspaces } from '@/constants/sort';

const labels: Record<string, string> = {
  alpha: 'Alpha',
  beta: 'beta',
  gamma: 'Gamma',
};

const packages = ['gamma', 'alpha', 'beta'];

describe('sortPackages', () => {
  it('returns a copy in insertion order for custom', () => {
    const result = sortPackages(packages, 'custom', (packageName) => labels[packageName]);

    expect(result).toEqual(packages);
    expect(result).not.toBe(packages);
  });

  it('sorts A to Z case-insensitively', () => {
    expect(sortPackages(packages, 'az', (packageName) => labels[packageName])).toEqual([
      'alpha',
      'beta',
      'gamma',
    ]);
  });

  it('sorts Z to A case-insensitively', () => {
    expect(sortPackages(packages, 'za', (packageName) => labels[packageName])).toEqual([
      'gamma',
      'beta',
      'alpha',
    ]);
  });

  it('reverses insertion order for recently added without mutating the input', () => {
    const result = sortPackages(packages, 'recent', (packageName) => labels[packageName]);

    expect(result).toEqual(['beta', 'alpha', 'gamma']);
    expect(packages).toEqual(['gamma', 'alpha', 'beta']);
  });
});

describe('sortWorkspaces', () => {
  const workspaces = [
    { name: 'Delta', createdAt: 200 },
    { name: 'beta', createdAt: 300 },
    { name: 'Charlie', createdAt: 100 },
  ];

  it('returns a copy in custom order', () => {
    const result = sortWorkspaces(workspaces, 'custom');

    expect(result).toEqual(workspaces);
    expect(result).not.toBe(workspaces);
  });

  it('sorts A to Z case-insensitively', () => {
    expect(sortWorkspaces(workspaces, 'az').map((workspace) => workspace.name)).toEqual([
      'beta',
      'Charlie',
      'Delta',
    ]);
  });

  it('sorts Z to A case-insensitively', () => {
    expect(sortWorkspaces(workspaces, 'za').map((workspace) => workspace.name)).toEqual([
      'Delta',
      'Charlie',
      'beta',
    ]);
  });

  it('sorts by newest creation time for recently added', () => {
    expect(sortWorkspaces(workspaces, 'recent').map((workspace) => workspace.name)).toEqual([
      'beta',
      'Delta',
      'Charlie',
    ]);
    expect(workspaces.map((workspace) => workspace.name)).toEqual(['Delta', 'beta', 'Charlie']);
  });
});
