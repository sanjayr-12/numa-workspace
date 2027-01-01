import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./test-integrity.mjs', import.meta.url));

function makeTree(t) {
  const root = mkdtempSync(join(tmpdir(), 'numa-test-integrity-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function write(root, relPath, content) {
  const absolutePath = join(root, relPath);
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, content);
  return absolutePath;
}

function runScript(root, args, env = {}) {
  const childEnv = { ...process.env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete childEnv[key];
    else childEnv[key] = value;
  }
  return spawnSync(process.execPath, [script, ...args, '--root', root], {
    encoding: 'utf8',
    env: childEnv,
  });
}

function git(root, args) {
  return execFileSync(
    'git',
    [
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.com',
      '-c',
      'commit.gpgsign=false',
      ...args,
    ],
    {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' },
    }
  );
}

function initGitWithBaseline(root) {
  git(root, ['init', '-q']);
  git(root, ['add', '.']);
  git(root, ['commit', '-qm', 'baseline']);
}

test('indexes protected files deterministically and ignores production edits', (t) => {
  const root = makeTree(t);
  write(root, '__tests__/app/a.test.ts', 'test a\n');
  write(root, '.maestro/smoke/a.yaml', 'flow\n');
  write(root, 'scripts/e2e/runner.sh', 'run\n');
  write(root, 'scripts/foo.test.mjs', 'test foo\n');
  write(root, '.github/scripts/slack.test.mjs', 'test slack\n');
  write(root, 'jest.config.js', 'module.exports = {};\n');
  write(root, '.github/workflows/bombadil.yml', 'name: Bombadil Web\n');
  write(root, '.github/workflows/ci.yml', 'name: CI\n');
  write(root, '.github/workflows/test-integrity.yml', 'name: Test Integrity\n');
  write(root, 'src/app.ts', 'export const a = 1;\n');
  write(root, 'scripts/other.mjs', 'console.log("not a test");\n');

  let result = runScript(root, ['check'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /test-baseline\.json is missing/);

  result = runScript(root, ['update'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 0, result.stderr);
  const baselinePath = join(root, 'test-baseline.json');
  const baselineText = readFileSync(baselinePath, 'utf8');
  const baseline = JSON.parse(baselineText);
  assert.equal(baseline.version, 1);
  assert.deepEqual(Object.keys(baseline.files), [
    '.github/scripts/slack.test.mjs',
    '.github/workflows/bombadil.yml',
    '.github/workflows/ci.yml',
    '.github/workflows/test-integrity.yml',
    '.maestro/smoke/a.yaml',
    '__tests__/app/a.test.ts',
    'jest.config.js',
    'scripts/e2e/runner.sh',
    'scripts/foo.test.mjs',
  ]);
  assert.ok(!('src/app.ts' in baseline.files));
  assert.ok(!('scripts/other.mjs' in baseline.files));

  result = runScript(root, ['check'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /test:integrity OK/);

  write(root, 'src/app.ts', 'export const a = 2;\n');
  result = runScript(root, ['check'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 0, result.stderr);

  result = runScript(root, ['update'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(baselinePath, 'utf8'), baselineText);
});

test('locked test changes fail check and require approval to re-index', (t) => {
  const root = makeTree(t);
  write(root, '.maestro/smoke/a.yaml', 'step one\n');
  let result = runScript(root, ['update'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 0, result.stderr);
  const baselinePath = join(root, 'test-baseline.json');
  const original = readFileSync(baselinePath, 'utf8');

  write(root, '.maestro/smoke/a.yaml', 'step one\nstep two\n');
  result = runScript(root, ['check'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Locked files changed/);
  assert.match(result.stderr, /\.maestro\/smoke\/a\.yaml/);

  result = runScript(root, ['update'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /refusing to re-index existing locked files/);
  assert.equal(readFileSync(baselinePath, 'utf8'), original);

  result = runScript(root, ['update'], { TEST_CHANGE_APPROVED: '1' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /TEST_CHANGE_APPROVED=1 accepted/);
  assert.notEqual(readFileSync(baselinePath, 'utf8'), original);

  result = runScript(root, ['check'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 0, result.stderr);
});

test('new protected tests can be indexed without approval but require indexing', (t) => {
  const root = makeTree(t);
  write(root, '__tests__/a.test.ts', 'test a\n');
  assert.equal(runScript(root, ['update']).status, 0);
  write(root, '__tests__/b.test.ts', 'test b\n');

  let result = runScript(root, ['check'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /New protected files not indexed/);
  assert.match(result.stderr, /__tests__\/b\.test\.ts/);

  result = runScript(root, ['update'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /1 added/);
  result = runScript(root, ['check'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 0, result.stderr);
});

test('deleted locked tests require approval to remove from the baseline', (t) => {
  const root = makeTree(t);
  const testPath = write(root, '__tests__/a.test.ts', 'test a\n');
  assert.equal(runScript(root, ['update']).status, 0);
  rmSync(testPath);

  let result = runScript(root, ['check'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Locked files deleted/);

  result = runScript(root, ['update'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /refusing to re-index existing locked files/);

  result = runScript(root, ['update'], { TEST_CHANGE_APPROVED: '1' });
  assert.equal(result.status, 0, result.stderr);
  const baseline = JSON.parse(readFileSync(join(root, 'test-baseline.json'), 'utf8'));
  assert.ok(!('__tests__/a.test.ts' in baseline.files));
});

test('malformed baselines fail closed', (t) => {
  const root = makeTree(t);
  write(root, '__tests__/a.test.ts', 'test a\n');
  write(root, 'test-baseline.json', '{broken');

  let result = runScript(root, ['check'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /not valid JSON/);

  write(root, 'test-baseline.json', JSON.stringify({ version: 2, files: {} }));
  result = runScript(root, ['check'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /unsupported version/);
});

test('guard blocks staged locked test edits without approval and allows approved updates', (t) => {
  const root = makeTree(t);
  write(root, '.maestro/smoke/a.yaml', 'step one\n');
  assert.equal(runScript(root, ['update']).status, 0);
  initGitWithBaseline(root);

  write(root, '.maestro/smoke/a.yaml', 'step one\nstep two\n');
  assert.equal(runScript(root, ['update'], { TEST_CHANGE_APPROVED: '1' }).status, 0);
  git(root, ['add', '-A']);

  let result = runScript(root, ['guard'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /TEST INTEGRITY BLOCK/);
  assert.match(result.stderr, /\.maestro\/smoke\/a\.yaml/);

  result = runScript(root, ['guard'], { TEST_CHANGE_APPROVED: '1' });
  assert.equal(result.status, 0, result.stderr);
});

test('guard requires a new test to be indexed and staged', (t) => {
  const root = makeTree(t);
  write(root, '__tests__/a.test.ts', 'test a\n');
  assert.equal(runScript(root, ['update']).status, 0);
  initGitWithBaseline(root);

  write(root, '__tests__/b.test.ts', 'test b\n');
  git(root, ['add', '__tests__/b.test.ts']);
  let result = runScript(root, ['guard'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /does not match staged protected files/);

  assert.equal(runScript(root, ['update'], { TEST_CHANGE_APPROVED: undefined }).status, 0);
  git(root, ['add', 'test-baseline.json']);
  result = runScript(root, ['guard'], { TEST_CHANGE_APPROVED: undefined });
  assert.equal(result.status, 0, result.stderr);
});

test('verify compares against the base-branch baseline, not a self-updated working baseline', (t) => {
  const root = makeTree(t);
  write(root, '.maestro/smoke/a.yaml', 'step one\n');
  assert.equal(runScript(root, ['update']).status, 0);
  initGitWithBaseline(root);

  write(root, '.maestro/smoke/a.yaml', 'step one\nstep two\n');
  assert.equal(runScript(root, ['update'], { TEST_CHANGE_APPROVED: '1' }).status, 0);

  let result = runScript(root, ['verify', '--base', 'HEAD'], {
    TEST_CHANGE_APPROVED: undefined,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /TEST INTEGRITY BLOCK/);
  assert.match(result.stderr, /against HEAD/);

  result = runScript(root, ['verify', '--base', 'HEAD'], { TEST_CHANGE_APPROVED: '1' });
  assert.equal(result.status, 0, result.stderr);
});

test('verify allows newly added indexed tests without approval and bootstraps a missing base baseline', (t) => {
  const root = makeTree(t);
  write(root, '__tests__/a.test.ts', 'test a\n');
  assert.equal(runScript(root, ['update']).status, 0);
  initGitWithBaseline(root);

  write(root, '__tests__/b.test.ts', 'test b\n');
  assert.equal(runScript(root, ['update'], { TEST_CHANGE_APPROVED: undefined }).status, 0);
  let result = runScript(root, ['verify', '--base', 'HEAD'], {
    TEST_CHANGE_APPROVED: undefined,
  });
  assert.equal(result.status, 0, result.stderr);

  const bootstrapRoot = makeTree(t);
  write(bootstrapRoot, '__tests__/a.test.ts', 'test a\n');
  git(bootstrapRoot, ['init', '-q']);
  git(bootstrapRoot, ['add', '.']);
  git(bootstrapRoot, ['commit', '-qm', 'without baseline']);
  assert.equal(runScript(bootstrapRoot, ['update']).status, 0);
  result = runScript(bootstrapRoot, ['verify', '--base', 'HEAD'], {
    TEST_CHANGE_APPROVED: undefined,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /baseline bootstrap/);
});
