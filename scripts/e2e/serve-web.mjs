#!/usr/bin/env node
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function sendFile(res, filePath) {
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  createReadStream(filePath).pipe(res);
}

export function createStaticServer(rootDir) {
  const root = resolve(rootDir);
  const indexPath = join(root, 'index.html');

  return createServer((req, res) => {
    const urlPath = (req.url ?? '/').split('?')[0];
    let decoded;
    try {
      decoded = decodeURIComponent(urlPath);
    } catch {
      res.writeHead(400);
      res.end('Bad request');
      return;
    }

    const candidate = resolve(root, `.${decoded}`);
    if (candidate !== root && !candidate.startsWith(`${root}${sep}`)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    if (existsSync(candidate) && statSync(candidate).isFile()) {
      sendFile(res, candidate);
      return;
    }

    if (extname(decoded) === '' && existsSync(indexPath)) {
      sendFile(res, indexPath);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rootDir = process.argv[2];
  const port = Number(process.argv[3] ?? process.env.PORT ?? 4173);
  if (!rootDir) {
    console.error('Usage: node scripts/e2e/serve-web.mjs <dist-dir> [port]');
    process.exit(1);
  }
  if (!existsSync(join(resolve(rootDir), 'index.html'))) {
    console.error(`Missing index.html in ${rootDir}`);
    process.exit(1);
  }

  const server = createStaticServer(rootDir);
  server.listen(port, '127.0.0.1', () => {
    console.log(`Serving ${rootDir} at http://127.0.0.1:${port}`);
  });
  const shutdown = () => server.close(() => process.exit(0));
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
