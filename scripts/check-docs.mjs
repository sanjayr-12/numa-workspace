import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const agentsPath = join(root, 'AGENTS.md');
const agents = readFileSync(agentsPath, 'utf8');
const lineCount = agents.split('\n').length;
const docsDir = join(root, 'docs');
const docs = readdirSync(docsDir)
  .filter((file) => file.endsWith('.md'))
  .sort();
const errors = [];

if (lineCount > 180) {
  errors.push(`AGENTS.md is ${lineCount} lines; the control-plane cap is 180.`);
}

if (!agents.includes('## Maintaining this file')) {
  errors.push('AGENTS.md is missing its "## Maintaining this file" policy.');
}

for (const doc of docs) {
  if (!agents.includes(`docs/${doc}`)) {
    errors.push(`docs/${doc} is not listed in AGENTS.md.`);
  }
}

const files = [agentsPath, ...docs.map((doc) => join(docsDir, doc))];

for (const file of files) {
  const dir = dirname(file);
  const text = readFileSync(file, 'utf8');

  for (const match of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const target = match[1];

    if (/^(https?:|mailto:|#)/.test(target)) {
      continue;
    }

    const path = target.split('#')[0].replace(/^<|>$/g, '');
    if (path && !existsSync(resolve(dir, path))) {
      errors.push(`${file.slice(root.length + 1)} links to missing ${target}`);
    }
  }
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`docs:check: ${error}`);
  }
  process.exit(1);
}

console.log(`docs:check OK — AGENTS.md ${lineCount} lines, ${docs.length} docs.`);
