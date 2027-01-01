import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import devVersion from './dev-version.cjs';

const { deriveDevVersionCode, formatDevVersion, updateDevProfile } = devVersion;

test('formats M.D.YY.HHMM in IST including UTC rollover', () => {
  assert.equal(formatDevVersion(new Date('2027-01-01T14:50:00.000Z')), '1.1.27.2020');
  assert.equal(formatDevVersion(new Date('2026-12-31T19:00:00.000Z')), '1.1.27.0030');
  assert.equal(formatDevVersion(new Date('2027-12-31T18:29:00.000Z')), '12.31.27.2359');
});

test('derives a monotonic Android versionCode within range', () => {
  const first = deriveDevVersionCode('1.1.27.2020');
  assert.equal(first, 14_464_580);
  assert.ok(first < deriveDevVersionCode('1.1.27.2021'));
  assert.ok(deriveDevVersionCode('2.1.27.0000') > deriveDevVersionCode('1.31.27.2359'));
  assert.ok(deriveDevVersionCode('12.31.99.2359') <= 2_100_000_000);
});

test('rejects malformed or impossible dev versions', () => {
  for (const value of [
    '1.1.27.202',
    '13.1.27.0000',
    '1.32.27.0000',
    '1.1.27.2400',
    '1.1.27.1260',
  ]) {
    assert.throws(() => deriveDevVersionCode(value));
  }
});

test('writes the generated version into only the dev profile', () => {
  const dir = mkdtempSync(join(tmpdir(), 'numa-dev-version-'));
  try {
    const path = join(dir, 'app.profiles.json');
    writeFileSync(
      path,
      JSON.stringify({
        production: { name: 'Numa Space', slug: 'numa-space' },
        dev: { name: 'Numa Space Dev', slug: 'numa-space-dev', version: '' },
      })
    );

    assert.equal(updateDevProfile('1.1.27.2020', path), '1.1.27.2020');
    const profiles = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(profiles.production.name, 'Numa Space');
    assert.equal(profiles.production.version, undefined);
    assert.equal(profiles.dev.version, '1.1.27.2020');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
