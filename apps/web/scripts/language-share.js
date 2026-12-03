import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const totals = new Map([
  ['JavaScript + JSX', 0],
  ['CSS', 0],
  ['TypeScript', 0],
  ['HTML', 0],
  ['Other', 0],
]);
const ignored = new Set(['node_modules', 'dist', 'coverage', 'screenshots', 'test-results', 'playwright-report']);

async function visit(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignored.has(entry.name)) await visit(path.join(directory, entry.name));
      continue;
    }
    const file = path.join(directory, entry.name);
    if (entry.name === 'package-lock.json') continue;
    const extension = path.extname(entry.name).toLowerCase();
    const group = ['.js', '.jsx'].includes(extension) ? 'JavaScript + JSX'
      : extension === '.css' ? 'CSS'
        : ['.ts', '.tsx'].includes(extension) ? 'TypeScript'
          : extension === '.html' ? 'HTML' : 'Other';
    totals.set(group, totals.get(group) + (await stat(file)).size);
  }
}

await visit(root);
const totalBytes = [...totals.values()].reduce((sum, value) => sum + value, 0);
for (const [language, bytes] of totals) {
  const percent = totalBytes ? (bytes / totalBytes) * 100 : 0;
  console.log(`${language}: ${percent.toFixed(1)}% (${bytes} bytes)`);
}
