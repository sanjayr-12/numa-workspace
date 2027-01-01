#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, relative, resolve, sep } from 'node:path';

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

function collectFiles(root, dir = root, files = new Map()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const absolutePath = join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(root, absolutePath, files);
    } else if (entry.isFile()) {
      const urlPath = `/${relative(root, absolutePath).split(sep).join('/')}`;
      files.set(urlPath, {
        content: readFileSync(absolutePath),
        contentType: MIME_TYPES[extname(entry.name).toLowerCase()] ?? 'application/octet-stream',
      });
    }
  }
  return files;
}

export function createStaticServer(rootDir) {
  const files = collectFiles(resolve(rootDir));
  const indexFile = files.get('/index.html') ?? null;

  return createServer((req, res) => {
    const rawPath = (req.url ?? '/').split('?')[0];
    let decoded;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      res.writeHead(400);
      res.end('Bad request');
      return;
    }

    if (
      decoded.includes('\0') ||
      decoded.includes('\\') ||
      decoded.split('/').some((segment) => segment === '.' || segment === '..')
    ) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    const file = files.get(decoded.startsWith('/') ? decoded : `/${decoded}`);
    if (file) {
      res.writeHead(200, {
        'Content-Type': file.contentType,
        'Cache-Control': 'no-store',
      });
      res.end(file.content);
      return;
    }

    if (extname(decoded) === '' && indexFile) {
      res.writeHead(200, {
        'Content-Type': indexFile.contentType,
        'Cache-Control': 'no-store',
      });
      res.end(indexFile.content);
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
