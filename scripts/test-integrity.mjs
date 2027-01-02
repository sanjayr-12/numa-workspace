#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const BASELINE_FILE = 'test-baseline.json';
const BASELINE_VERSION = 1;
const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAX_BUFFER = 64 * 1024 * 1024;
const GATE_PATHS = new Set([
  '.github/workflows/android-e2e.yml',
  '.github/workflows/bombadil.yml',
  '.github/workflows/ci.yml',
  '.github/workflows/performance.yml',
  '.github/workflows/test-integrity.yml',
  'jest.config.js',
  'scripts/test-integrity.mjs',
]);
const SCAN_ROOTS = ['__tests__', '.maestro', 'scripts', '.github/scripts'];

function comparePaths(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function normalizePath(filePath) {
  return filePath.replaceAll('\\', '/').replace(/^\.\//, '');
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function hashFile(filePath) {
  return sha256(readFileSync(filePath));
}

export function isProtectedPath(filePath) {
  const file = normalizePath(filePath);
  if (GATE_PATHS.has(file)) return true;
  if (file.startsWith('__tests__/')) return true;
  if (file.startsWith('.maestro/')) return true;
  if (file.startsWith('scripts/e2e/')) return true;
  if (file.startsWith('scripts/') && file.endsWith('.test.mjs')) return true;
  if (file.startsWith('.github/scripts/') && file.endsWith('.test.mjs')) return true;
  return false;
}

function walkProtected(root, relDir, files) {
  const absoluteDir = join(root, relDir);
  if (!existsSync(absoluteDir)) return;

  for (const entry of readdirSync(absoluteDir, { withFileTypes: true })) {
    const relPath = normalizePath(`${relDir}/${entry.name}`);
    if (entry.isDirectory()) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      walkProtected(root, relPath, files);
    } else if (entry.isFile() && isProtectedPath(relPath)) {
      files.set(relPath, hashFile(join(root, relPath)));
    }
  }
}

export function collectProtectedFiles(root) {
  const files = new Map();
  for (const scanRoot of SCAN_ROOTS) {
    walkProtected(root, scanRoot, files);
  }
  for (const gatePath of GATE_PATHS) {
    const absolutePath = join(root, gatePath);
    if (existsSync(absolutePath) && statSync(absolutePath).isFile()) {
      files.set(gatePath, hashFile(absolutePath));
    }
  }
  return new Map([...files.entries()].sort(([a], [b]) => comparePaths(a, b)));
}

export function parseBaselineText(text, source = BASELINE_FILE) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`${source} is not valid JSON`);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${source} must be a JSON object`);
  }
  if (parsed.version !== BASELINE_VERSION) {
    throw new Error(`${source} has unsupported version ${String(parsed.version)}`);
  }
  if (!parsed.files || typeof parsed.files !== 'object' || Array.isArray(parsed.files)) {
    throw new Error(`${source} must contain a files object`);
  }

  const entries = {};
  for (const [rawPath, hash] of Object.entries(parsed.files)) {
    const filePath = normalizePath(rawPath);
    if (
      !filePath ||
      filePath === '..' ||
      filePath.startsWith('../') ||
      filePath.startsWith('/') ||
      typeof hash !== 'string' ||
      !/^[0-9a-f]{64}$/.test(hash)
    ) {
      throw new Error(`${source} has an invalid entry for ${rawPath}`);
    }
    entries[filePath] = hash;
  }
  return entries;
}

export function diffBaselines(baseEntries, currentFiles) {
  const added = [];
  const modified = [];
  const deleted = [];

  for (const [filePath, hash] of currentFiles) {
    if (!(filePath in baseEntries)) {
      added.push(filePath);
    } else if (baseEntries[filePath] !== hash) {
      modified.push(filePath);
    }
  }
  for (const filePath of Object.keys(baseEntries)) {
    if (!currentFiles.has(filePath)) {
      deleted.push(filePath);
    }
  }

  return {
    added: added.sort(comparePaths),
    modified: modified.sort(comparePaths),
    deleted: deleted.sort(comparePaths),
  };
}

function hasChanges(diff) {
  return diff.added.length > 0 || diff.modified.length > 0 || diff.deleted.length > 0;
}

function describeDiff(diff) {
  const lines = [];
  if (diff.added.length > 0) {
    lines.push('  New protected files not indexed:');
    for (const filePath of diff.added) lines.push(`    + ${filePath}`);
  }
  if (diff.modified.length > 0) {
    lines.push('  Locked files changed:');
    for (const filePath of diff.modified) lines.push(`    ~ ${filePath}`);
  }
  if (diff.deleted.length > 0) {
    lines.push('  Locked files deleted:');
    for (const filePath of diff.deleted) lines.push(`    - ${filePath}`);
  }
  return lines.join('\n');
}

function formatBaseline(files) {
  const sortedEntries = [...files.entries()].sort(([a], [b]) => comparePaths(a, b));
  return `${JSON.stringify(
    { version: BASELINE_VERSION, files: Object.fromEntries(sortedEntries) },
    null,
    2
  )}\n`;
}

function readBaseline(root, { allowMissing = false } = {}) {
  const baselinePath = join(root, BASELINE_FILE);
  if (!existsSync(baselinePath)) {
    if (allowMissing) return null;
    throw new Error(`${BASELINE_FILE} is missing. Run \`pnpm test:index\` after tests pass.`);
  }
  return parseBaselineText(readFileSync(baselinePath, 'utf8'), BASELINE_FILE);
}

function writeBaseline(root, files) {
  writeFileSync(join(root, BASELINE_FILE), formatBaseline(files));
}

function gitFailure(args, error) {
  const detail = error?.stderr ? String(error.stderr).trim() : error?.message;
  return new Error(`git ${args.join(' ')} failed: ${detail}`);
}

function gitText(root, args, { allowFailure = false } = {}) {
  try {
    return execFileSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      maxBuffer: MAX_BUFFER,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    if (allowFailure) return null;
    throw gitFailure(args, error);
  }
}

function gitBuffer(root, args) {
  try {
    return execFileSync('git', ['-C', root, ...args], {
      maxBuffer: MAX_BUFFER,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    throw gitFailure(args, error);
  }
}

function stagedProtectedFiles(root) {
  const listed = gitText(root, ['ls-files', '-z', '--cached']);
  const files = new Map();
  for (const rawPath of listed.split('\0')) {
    if (!rawPath) continue;
    const filePath = normalizePath(rawPath);
    if (!isProtectedPath(filePath)) continue;
    files.set(filePath, sha256(gitBuffer(root, ['show', `:${filePath}`])));
  }
  return new Map([...files.entries()].sort(([a], [b]) => comparePaths(a, b)));
}

function blockedMessage(changed, { base = null, staged = false } = {}) {
  const context = base
    ? `against ${base}`
    : staged
      ? 'in the staged commit'
      : 'in test-baseline.json';
  return [
    `TEST INTEGRITY BLOCK: existing proven-passing test/gate assets changed ${context}.`,
    describeDiff(changed),
    'These files already passed and are locked by test-baseline.json.',
    'Only change an existing test when the source behavior or requirement intentionally changed; a failing test is an app regression until proven otherwise.',
    'If the change is intentional, get explicit user approval, then use PR label `test-change-approved` (local commits: TEST_CHANGE_APPROVED=1), run `pnpm test:index`, and commit the updated test-baseline.json.',
  ].join('\n');
}

export function runCheck(root) {
  try {
    const baseline = readBaseline(root);
    const current = collectProtectedFiles(root);
    const diff = diffBaselines(baseline, current);
    if (hasChanges(diff)) {
      console.error('TEST INTEGRITY: test-baseline.json is stale.');
      console.error(describeDiff(diff));
      console.error('Run `pnpm test:index` after tests pass and stage test-baseline.json.');
      console.error(
        'Do not edit an existing indexed test or flow to make a failing test pass unless the source logic or requirement intentionally changed.'
      );
      return false;
    }
    console.log(`test:integrity OK — ${current.size} protected files match ${BASELINE_FILE}.`);
    return true;
  } catch (error) {
    console.error(`test:integrity: ${error.message}`);
    return false;
  }
}

export function runUpdate(root, env = process.env) {
  try {
    const existing = readBaseline(root, { allowMissing: true });
    const current = collectProtectedFiles(root);
    const diff = existing
      ? diffBaselines(existing, current)
      : { added: [...current.keys()].sort(comparePaths), modified: [], deleted: [] };
    const locked = diff.modified.length > 0 || diff.deleted.length > 0;
    const approved = env.TEST_CHANGE_APPROVED === '1';

    if (locked && !approved) {
      console.error(
        'TEST INTEGRITY BLOCK: refusing to re-index existing locked files without approval.'
      );
      console.error(describeDiff({ added: [], modified: diff.modified, deleted: diff.deleted }));
      console.error(
        'Existing tests/flows in test-baseline.json already passed. Fix the app unless the source behavior or requirement intentionally changed.'
      );
      console.error(
        'If this test update is intentional, get explicit user approval, then run `TEST_CHANGE_APPROVED=1 pnpm test:index`.'
      );
      return false;
    }

    writeBaseline(root, current);
    console.log(
      `test:index: ${current.size} protected files indexed (${diff.added.length} added, ${diff.modified.length} updated, ${diff.deleted.length} removed).`
    );
    if (locked && approved) {
      console.log('test:index: TEST_CHANGE_APPROVED=1 accepted the existing locked-file changes.');
    }
    return true;
  } catch (error) {
    console.error(`test:index: ${error.message}`);
    return false;
  }
}

export function runGuard(root, env = process.env) {
  try {
    const inside = gitText(root, ['rev-parse', '--is-inside-work-tree'], { allowFailure: true });
    if (inside?.trim() !== 'true') {
      throw new Error('guard requires a git working tree');
    }

    const staged = stagedProtectedFiles(root);
    const stagedBaselineText = gitText(root, ['show', `:${BASELINE_FILE}`], {
      allowFailure: true,
    });
    const headBaselineText = gitText(root, ['show', `HEAD:${BASELINE_FILE}`], {
      allowFailure: true,
    });
    const approved = env.TEST_CHANGE_APPROVED === '1';

    if (headBaselineText === null) {
      if (stagedBaselineText === null) return true;
      const stagedBaseline = parseBaselineText(stagedBaselineText, `staged ${BASELINE_FILE}`);
      const stale = diffBaselines(stagedBaseline, staged);
      if (hasChanges(stale)) {
        console.error(
          'TEST INTEGRITY: staged test-baseline.json does not match staged protected files.'
        );
        console.error(describeDiff(stale));
        console.error('Run `pnpm test:index`, stage test-baseline.json, and retry the commit.');
        return false;
      }
      return true;
    }

    const headBaseline = parseBaselineText(headBaselineText, `HEAD:${BASELINE_FILE}`);
    const diff = diffBaselines(headBaseline, staged);
    if ((diff.modified.length > 0 || diff.deleted.length > 0) && !approved) {
      console.error(
        blockedMessage(
          { added: [], modified: diff.modified, deleted: diff.deleted },
          { staged: true }
        )
      );
      return false;
    }

    if (stagedBaselineText === null) {
      console.error(`TEST INTEGRITY: ${BASELINE_FILE} is not present in the staged commit.`);
      console.error('Run `pnpm test:index`, stage test-baseline.json, and retry the commit.');
      return false;
    }

    const stagedBaseline = parseBaselineText(stagedBaselineText, `staged ${BASELINE_FILE}`);
    const stale = diffBaselines(stagedBaseline, staged);
    if (hasChanges(stale)) {
      console.error(
        'TEST INTEGRITY: staged test-baseline.json does not match staged protected files.'
      );
      console.error(describeDiff(stale));
      console.error('Run `pnpm test:index`, stage test-baseline.json, and retry the commit.');
      return false;
    }
    return true;
  } catch (error) {
    console.error(`test:integrity guard: ${error.message}`);
    return false;
  }
}

export function runVerify(root, base, env = process.env) {
  try {
    if (!base) throw new Error('verify requires --base <git-ref>');
    const baseCommit = gitText(root, ['rev-parse', '--verify', `${base}^{commit}`], {
      allowFailure: true,
    });
    if (!baseCommit) throw new Error(`base ref "${base}" is not available`);

    const current = collectProtectedFiles(root);
    const approved = env.TEST_CHANGE_APPROVED === '1';
    const baseBaselineText = gitText(root, ['show', `${base}:${BASELINE_FILE}`], {
      allowFailure: true,
    });

    if (baseBaselineText !== null) {
      const baseBaseline = parseBaselineText(baseBaselineText, `${base}:${BASELINE_FILE}`);
      const diff = diffBaselines(baseBaseline, current);
      const locked = {
        added: [],
        modified: diff.modified,
        deleted: diff.deleted,
      };
      if ((locked.modified.length > 0 || locked.deleted.length > 0) && !approved) {
        console.error(blockedMessage(locked, { base }));
        return false;
      }
      if (locked.modified.length > 0 || locked.deleted.length > 0) {
        console.log(
          `test:integrity: TEST_CHANGE_APPROVED=1 accepted ${locked.modified.length + locked.deleted.length} changed locked file(s) against ${base}.`
        );
      }
    } else {
      console.log(
        `test:integrity: no ${BASELINE_FILE} on ${base}; treating this as baseline bootstrap.`
      );
    }

    const workingBaseline = readBaseline(root);
    const stale = diffBaselines(workingBaseline, current);
    if (hasChanges(stale)) {
      console.error('TEST INTEGRITY: working-tree test-baseline.json is stale.');
      console.error(describeDiff(stale));
      console.error('Run `pnpm test:index` after tests pass and commit test-baseline.json.');
      console.error('Existing locked changes require explicit approval before re-indexing.');
      return false;
    }

    console.log(
      `test:integrity OK — working tree matches ${BASELINE_FILE} (${current.size} locked files).`
    );
    return true;
  } catch (error) {
    console.error(`test:integrity verify: ${error.message}`);
    return false;
  }
}

function parseCli(argv) {
  const args = argv.length === 0 ? ['check'] : argv;
  const command = args[0];
  if (!['check', 'update', 'guard', 'verify'].includes(command)) {
    throw new Error(`unknown command "${command}". Use check, update, guard, or verify.`);
  }

  let root = DEFAULT_ROOT;
  let base = null;
  for (let index = 1; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--root') {
      const value = args[++index];
      if (!value) throw new Error('--root requires a directory');
      root = resolve(value);
    } else if (arg.startsWith('--root=')) {
      root = resolve(arg.slice('--root='.length));
    } else if (arg === '--base') {
      const value = args[++index];
      if (!value) throw new Error('--base requires a git ref');
      base = value;
    } else if (arg.startsWith('--base=')) {
      base = arg.slice('--base='.length);
    } else {
      throw new Error(`unknown option "${arg}"`);
    }
  }
  return { command, root, base };
}

export function runCli(argv = process.argv.slice(2), env = process.env) {
  try {
    const { command, root, base } = parseCli(argv);
    if (command === 'check') return runCheck(root) ? 0 : 1;
    if (command === 'update') return runUpdate(root, env) ? 0 : 1;
    if (command === 'guard') return runGuard(root, env) ? 0 : 1;
    return runVerify(root, base, env) ? 0 : 1;
  } catch (error) {
    console.error(`test:integrity: ${error.message}`);
    return 1;
  }
}

const entryPoint = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : null;
if (entryPoint === import.meta.url) {
  process.exitCode = runCli();
}
