#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createStaticServer } from './serve-web.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
let timeLimit = process.env.BOMBADIL_TIME_LIMIT ?? '1m';
let outputPath = process.env.BOMBADIL_OUTPUT ?? join(tmpdir(), 'numa-bombadil-trace');

for (let index = 2; index < process.argv.length; index += 1) {
  const arg = process.argv[index];
  if (arg === '--') {
    continue;
  } else if (arg.startsWith('--time-limit=')) {
    timeLimit = arg.slice('--time-limit='.length);
  } else if (arg === '--time-limit') {
    const value = process.argv[++index];
    if (!value) {
      console.error('--time-limit requires a value');
      process.exit(1);
    }
    timeLimit = value;
  } else if (arg.startsWith('--output=')) {
    outputPath = arg.slice('--output='.length);
  } else if (arg === '--output') {
    const value = process.argv[++index];
    if (!value) {
      console.error('--output requires a path');
      process.exit(1);
    }
    outputPath = value;
  } else {
    console.error(`Unknown option "${arg}"`);
    process.exit(1);
  }
}

const distDir = mkdtempSync(join(tmpdir(), 'numa-bombadil-web-'));
let server = null;

try {
  const exported = spawnSync(
    'pnpm',
    ['exec', 'expo', 'export', '--platform', 'web', '--output-dir', distDir],
    { cwd: root, stdio: 'inherit' }
  );
  if (exported.status !== 0) {
    process.exitCode = exported.status ?? 1;
  } else {
    server = createStaticServer(distDir);
    await new Promise((resolveListening, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolveListening);
    });
    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : null;
    if (!port) throw new Error('Unable to determine the static server port');
    const origin = `http://127.0.0.1:${port}`;
    mkdirSync(dirname(outputPath), { recursive: true });

    console.log(`Bombadil exploring ${origin} for ${timeLimit}`);
    const result = await new Promise((resolveResult, reject) => {
      const child = spawn(
        'pnpm',
        [
          'exec',
          'bombadil',
          'browser',
          'test',
          '--headless',
          '--width',
          '400',
          '--height',
          '844',
          '--time-limit',
          timeLimit,
          '--exit-on-violation',
          '--output-path',
          outputPath,
          '--output-path-overwrite',
          origin,
          'scripts/e2e/bombadil/specification.ts',
        ],
        { cwd: root, stdio: 'inherit', env: process.env }
      );
      child.on('error', reject);
      child.on('close', (code, signal) => {
        resolveResult(code ?? (signal ? 1 : 0));
      });
    });
    process.exitCode = result;
  }
} finally {
  if (server) {
    await new Promise((resolveClose) => server.close(resolveClose));
  }
  rmSync(distDir, { recursive: true, force: true });
}
