// PR53.10: every vendored file must be listed in CREDITS.md with its version, licence, source and current SHA-256.
// Source-text contract (PR60.2): SHA-256 hashes of vendored files against CREDITS.md.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import assert from 'node:assert/strict';

const root = new URL('..', import.meta.url).pathname;
const VENDOR_DIRS = ['vendor', 'export/vendor', 'tests/vendor'];

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else out.push(p);
  }
  return out;
}

const credits = readFileSync(join(root, 'CREDITS.md'), 'utf8');
const rows = credits.split('\n').filter((l) => l.startsWith('| `'));
const problems = [];
const seen = new Set();

for (const dir of VENDOR_DIRS) {
  let found = [];
  try { found = files(join(root, dir)); } catch { continue; }
  for (const abs of found) {
    const rel = relative(root, abs);
    seen.add(rel);
    const row = rows.find((r) => r.startsWith('| `' + rel + '`'));
    if (!row) { problems.push(rel + ': missing from CREDITS.md'); continue; }
    const sha = createHash('sha256').update(readFileSync(abs)).digest('hex');
    if (!row.includes(sha)) problems.push(rel + ': SHA-256 in CREDITS.md does not match the file (' + sha + ')');
    const cols = row.split('|').map((c) => c.trim());
    if (cols.length < 7 || cols[2] === '' || cols[3] === '' || cols[4] === '') problems.push(rel + ': row needs version, licence and source');
  }
}
for (const r of rows) {
  const rel = r.split('`')[1];
  if (!seen.has(rel)) problems.push(rel + ': listed in CREDITS.md but not present');
}
assert.deepEqual(problems, [], problems.join('\n'));
console.log('vendor-provenance: ' + seen.size + ' vendored files listed with matching checksums');
