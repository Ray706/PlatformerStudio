// PR53.9: every console.log under editor/ and utils/ must sit inside a dev-flag gate.
// Source-text contract (PR60.2): static policy over the source: console.log calls must be gated.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import assert from 'node:assert/strict';

const root = new URL('..', import.meta.url).pathname;
const SKIP = new Set(['dev-flags.js']);
const GATE = /__DEV__|devcheckEnabled\s*\(/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.js') && !SKIP.has(name)) out.push(p);
  }
  return out;
}

// A console call is gated when its own line, or an enclosing block opener above it, mentions a dev flag.
function isGated(lines, idx) {
  if (GATE.test(lines[idx])) return true;
  let depth = 0;
  for (let i = idx - 1; i >= 0; i--) {
    const line = lines[i];
    for (let k = line.length - 1; k >= 0; k--) {
      const ch = line[k];
      if (ch === '}') depth++;
      else if (ch === '{') {
        if (depth === 0) {
          if (GATE.test(line)) return true;
          // keep walking outward past this opener
        } else depth--;
      }
    }
  }
  return false;
}

const offenders = [];
let total = 0;
for (const file of [...walk(join(root, 'editor')), ...walk(join(root, 'utils'))]) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, idx) => {
    if (!/\bconsole\.log\s*\(/.test(line)) return;
    total++;
    if (!isGated(lines, idx)) offenders.push(`${relative(root, file)}:${idx + 1}`);
  });
}
assert.deepEqual(offenders, [], 'ungated console.log calls: ' + offenders.join(', '));
console.log(`console-gate: ${total} console.log calls checked, all gated`);
