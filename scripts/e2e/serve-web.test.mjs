import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

import { createStaticServer } from './serve-web.mjs';

function rawStatus(origin, path) {
  const url = new URL(origin);
  return new Promise((resolve, reject) => {
    const request = httpRequest(
      {
        hostname: url.hostname,
        port: url.port,
        path,
      },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      }
    );
    request.on('error', reject);
    request.end();
  });
}

async function withServer(files, callback) {
  const root = mkdtempSync(join(tmpdir(), 'numa-web-server-'));
  for (const [relPath, content] of Object.entries(files)) {
    const absolutePath = join(root, relPath);
    mkdirSync(dirname(absolutePath), { recursive: true });
    writeFileSync(absolutePath, content);
  }
  const server = createStaticServer(root);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  const origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  try {
    await callback(origin);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    rmSync(root, { recursive: true, force: true });
  }
}

test('serves static assets, SPA routes, and rejects missing assets', async () => {
  await withServer(
    {
      'index.html': '<!doctype html><div id="root"></div>',
      'app.js': 'console.log("app");',
      'assets/icon.png': 'fake-png',
    },
    async (origin) => {
      const index = await fetch(`${origin}/`);
      assert.equal(index.status, 200);
      assert.match(index.headers.get('content-type') ?? '', /text\/html/);
      assert.match(await index.text(), /id="root"/);

      const route = await fetch(`${origin}/settings`);
      assert.equal(route.status, 200);
      assert.match(route.headers.get('content-type') ?? '', /text\/html/);
      assert.match(await route.text(), /id="root"/);

      const script = await fetch(`${origin}/app.js`);
      assert.equal(script.status, 200);
      assert.match(script.headers.get('content-type') ?? '', /text\/javascript/);
      assert.equal(await script.text(), 'console.log("app");');

      const asset = await fetch(`${origin}/assets/icon.png`);
      assert.equal(asset.status, 200);
      assert.equal(asset.headers.get('content-type'), 'image/png');

      const missing = await fetch(`${origin}/assets/missing.png`);
      assert.equal(missing.status, 404);

      assert.equal(await rawStatus(origin, '/%2e%2e/secret'), 403);
    }
  );
});

test('returns 400 for malformed percent encoding', async () => {
  await withServer({ 'index.html': '<!doctype html>' }, async (origin) => {
    assert.equal(await rawStatus(origin, '/%E0%A4%A'), 400);
  });
});
