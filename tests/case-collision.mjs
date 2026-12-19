// Fails when two workspace paths differ only by letter case (they collide on
// case-insensitive filesystems such as macOS and Windows defaults).
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['.git', 'node_modules']);

async function walk(dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = join(dir, entry.name);
    out.push(relative(root, full).split('\\').join('/'));
    if (entry.isDirectory()) await walk(full, out);
  }
  return out;
}

const paths = await walk(root);
const seen = new Map();
const collisions = [];
for (const p of paths) {
  const key = p.toLowerCase();
  if (seen.has(key) && seen.get(key) !== p) collisions.push([seen.get(key), p]);
  else seen.set(key, p);
}
assert.deepEqual(collisions, [], 'paths differ only by case: ' + JSON.stringify(collisions));
console.log('case collisions: none across ' + paths.length + ' workspace paths');
