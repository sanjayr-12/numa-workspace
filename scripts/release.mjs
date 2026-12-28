#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const releaseDir = join(root, '.release');
const packagePath = join(root, 'package.json');
const changelogPath = join(root, 'CHANGELOG.md');
const notesDir = join(root, 'release-notes');

const BUMP_RANK = { patch: 0, minor: 1, major: 2 };
const GROUPS = {
  feat: 'Added',
  fix: 'Fixed',
  perf: 'Performance',
  refactor: 'Changed',
  docs: 'Documentation',
  chore: 'Maintenance',
  test: 'Tests',
};
const GROUP_ORDER = [
  'Added',
  'Changed',
  'Fixed',
  'Performance',
  'Documentation',
  'Tests',
  'Maintenance',
  'Changes',
];

function fail(message) {
  console.error(`release: ${message}`);
  process.exit(1);
}

function readPackage() {
  return JSON.parse(readFileSync(packagePath, 'utf8'));
}

function parseVersion(value, label = 'package.json version') {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value.trim());
  if (!match) {
    fail(`${label} "${value}" is not a plain X.Y.Z semantic version`);
  }
  return { major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

function isNewerVersion(candidate, current) {
  const next = parseVersion(candidate, 'next version');
  const running = parseVersion(current);
  if (next.major !== running.major) {
    return next.major > running.major;
  }
  if (next.minor !== running.minor) {
    return next.minor > running.minor;
  }
  return next.patch > running.patch;
}

function nextVersion(version, bump) {
  const parsed = parseVersion(version);
  if (bump === 'major') {
    return `${parsed.major + 1}.0.0`;
  }
  if (bump === 'minor') {
    return `${parsed.major}.${parsed.minor + 1}.0`;
  }
  return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
}

function readEntries() {
  if (!existsSync(releaseDir)) {
    return [];
  }
  return readdirSync(releaseDir)
    .filter((name) => name.endsWith('.md') && name.toLowerCase() !== 'readme.md')
    .sort()
    .map((name) => readEntry(name));
}

function readEntry(name) {
  const content = readFileSync(join(releaseDir, name), 'utf8');
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(content);
  if (!match) {
    fail(`.release/${name} is missing a --- front matter block`);
  }

  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim()) {
      continue;
    }
    const separator = line.indexOf(':');
    if (separator === -1) {
      fail(`.release/${name} has an invalid front matter line: ${line}`);
    }
    const key = line.slice(0, separator).trim();
    const value = line
      .slice(separator + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '');
    meta[key] = value;
  }

  if (meta.bump !== undefined && !(meta.bump in BUMP_RANK)) {
    fail(`.release/${name} must declare bump: patch, minor, or major`);
  }
  if (!meta.version && !(meta.bump in BUMP_RANK)) {
    fail(`.release/${name} must declare bump: patch, minor, or major`);
  }
  if (meta.version) {
    parseVersion(meta.version, `.release/${name} version`);
  }

  const body = match[2].trim();
  if (!body) {
    fail(`.release/${name} needs a release note body`);
  }
  if (body.length > 220) {
    fail(
      `.release/${name} body must be 220 characters or fewer to stay scannable in the changelog`
    );
  }
  if (
    /`|https?:\/\/|\]\(|@[\w-]+\/|\.(?:kt|kts|tsx?|jsx?|json|md|ya?ml)\b|^[#>*_-]\s/i.test(body)
  ) {
    fail(
      `.release/${name} body should be plain user-facing copy without code spans, links, file paths, or Markdown formatting`
    );
  }

  return {
    name,
    bump: meta.bump ?? null,
    version: meta.version || null,
    type: meta.type || 'chore',
    body,
  };
}

function highestBump(entries) {
  return entries.reduce(
    (highest, entry) =>
      entry.bump && BUMP_RANK[entry.bump] > BUMP_RANK[highest] ? entry.bump : highest,
    'patch'
  );
}

function explicitVersion(entries) {
  const versions = [
    ...new Set(entries.filter((entry) => entry.version).map((entry) => entry.version)),
  ];
  if (versions.length > 1) {
    fail(`release declarations target conflicting versions: ${versions.join(', ')}`);
  }
  return versions[0] ?? null;
}

function renderSection(version, date, entries) {
  const grouped = new Map();
  for (const entry of entries) {
    const group = GROUPS[entry.type] ?? 'Changes';
    if (!grouped.has(group)) {
      grouped.set(group, []);
    }
    grouped.get(group).push(entry);
  }

  const lines = [`## ${version} — ${date}`, ''];
  for (const group of GROUP_ORDER) {
    const items = grouped.get(group);
    if (!items?.length) {
      continue;
    }
    lines.push(`### ${group}`, '');
    for (const entry of items) {
      lines.push(`- ${entry.body.replace(/\s*\n\s*/g, ' ').trim()}`);
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd() + '\n';
}

function printStatus() {
  const { version } = readPackage();
  const entries = readEntries();
  console.log(`Current version: ${version}`);

  if (entries.length === 0) {
    console.log('No release declarations. Nothing to release.');
    return null;
  }

  const bump = highestBump(entries);
  const target = explicitVersion(entries);
  const next = target ?? nextVersion(version, bump);
  if (!isNewerVersion(next, version)) {
    fail(`next version ${next} must be newer than current version ${version}`);
  }
  console.log('Accumulated changes:');
  for (const entry of entries) {
    const label = entry.version ? `v${entry.version}` : entry.bump;
    console.log(`  ${label.padEnd(8)} ${entry.type.padEnd(8)} .release/${entry.name}`);
  }
  console.log(`Next version: ${next} (${target ? 'explicit target' : bump})`);
  return { version, entries, bump, next, explicit: Boolean(target) };
}

function updateChangelog(section) {
  const header = '# Changelog';
  const existing = existsSync(changelogPath) ? readFileSync(changelogPath, 'utf8').trim() : '';
  const withoutHeader = existing.startsWith(header)
    ? existing.slice(header.length).trim()
    : existing;
  const next = [header, '', section.trimEnd(), withoutHeader, ''].filter(Boolean).join('\n\n');
  writeFileSync(changelogPath, `${next.trimEnd()}\n`);
}

function prepare({ createTag }) {
  const status = printStatus();
  if (!status) {
    fail('nothing to release; add a .release/*.md declaration first');
  }

  const { version, bump, next, entries, explicit } = status;
  const date = new Date().toISOString().slice(0, 10);
  const section = renderSection(next, date, entries);
  const pkg = readPackage();
  pkg.version = next;
  writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`);
  updateChangelog(section);
  mkdirSync(notesDir, { recursive: true });
  writeFileSync(join(notesDir, `v${next}.md`), section);
  execFileSync(process.execPath, [join(root, 'scripts', 'release-notes.mjs')], {
    cwd: root,
    stdio: 'inherit',
  });
  for (const entry of entries) {
    rmSync(join(releaseDir, entry.name));
  }

  if (createTag) {
    execFileSync('git', ['tag', `v${next}`], { cwd: root, stdio: 'inherit' });
  }

  console.log(`Prepared ${version} -> ${next} (${explicit ? 'explicit target' : bump}).`);
  console.log(`Consumed ${entries.length} release declaration(s).`);
  if (createTag) {
    console.log(`Created local tag v${next}. It has not been pushed.`);
  } else {
    console.log('No tag created; pushing a release commit to main triggers Release Build.');
  }
  console.log('');
  console.log('Next (on dev):');
  console.log(
    '  git add package.json CHANGELOG.md release-notes src/constants/release-notes.generated.ts .release'
  );
  console.log(`  git commit -m "chore(release): ${next}"`);
  console.log('  git push origin dev');
  console.log('  # When ready for device testing, trigger the Numa Space Dev build:');
  console.log('  pnpm release:dev');
  console.log(
    '  # After testing the Numa Space Dev build, merge into main with the release subject:'
  );
  console.log('  git switch main');
  console.log(`  git merge --no-ff dev -m "chore(release): ${next}"`);
  console.log('  git push origin main');
}

function gitOutput(args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
}

function triggerDevBuild(flags) {
  const modeFlags = flags.filter((flag) => flag === '--native' || flag === '--ota');
  if (modeFlags.length > 1) {
    fail('choose at most one of --native or --ota');
  }
  const unknown = flags.filter((flag) => flag !== '--native' && flag !== '--ota');
  if (unknown.length > 0) {
    fail(`unknown dev release option(s): ${unknown.join(', ')}`);
  }
  const buildMode = flags.includes('--native')
    ? 'native'
    : flags.includes('--ota')
      ? 'ota'
      : 'auto';

  let branch;
  let status;
  let localCommit;
  let remoteCommit;
  try {
    branch = gitOutput(['rev-parse', '--abbrev-ref', 'HEAD']);
    status = gitOutput(['status', '--porcelain']);
    localCommit = gitOutput(['rev-parse', 'HEAD']);
    remoteCommit = gitOutput(['ls-remote', 'origin', 'refs/heads/dev']).split(/\s+/)[0] ?? '';
  } catch {
    fail('could not inspect the git repository or origin/dev');
  }
  if (branch !== 'dev') {
    fail(`switch to the dev branch before triggering a dev release (current: ${branch})`);
  }
  if (status) {
    fail('commit all changes on dev before triggering a dev release');
  }
  if (!remoteCommit || remoteCommit !== localCommit) {
    fail('push dev first; origin/dev does not match the local commit');
  }

  try {
    execFileSync(
      'gh',
      ['workflow', 'run', 'dev-build.yml', '--ref', 'dev', '-f', `build_mode=${buildMode}`],
      { cwd: root, stdio: 'inherit' }
    );
  } catch {
    fail('could not trigger Dev Build; check that GitHub CLI is installed and authenticated');
  }
  console.log(
    `Triggered Numa Space Dev build (${buildMode}) for dev at ${localCommit.slice(0, 7)}.`
  );
  console.log('Track it with: gh run list --workflow dev-build.yml --branch dev --limit 1');
}

const [command = 'status', ...flags] = process.argv.slice(2);
if (command === 'status') {
  printStatus();
} else if (command === 'prepare') {
  prepare({ createTag: flags.includes('--tag') });
} else if (command === 'dev') {
  triggerDevBuild(flags);
} else {
  fail(`unknown command "${command}"; use status, prepare, or dev`);
}
