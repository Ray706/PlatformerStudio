// PR55.12: every external library or font the app loads is listed in docs/vendor.md, and every
// esm.sh package import carries an exact version. Scans the app source (not tests, docs or the
// vendored copies, which vendor-provenance.mjs already checks). Run: node tests/external-pins.mjs
// Source-text contract (PR60.2): static policy over the source, docs/vendor.md and the index.html import map.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SCAN_DIRS = ['', 'utils', 'editor', 'export', 'templates', 'locales'];
const SCAN_EXT = new Set(['.html', '.js', '.mjs', '.jsx', '.ts', '.tsx', '.css', '.tpl']);
const SKIP_DIRS = new Set(['vendor', 'tests', 'docs', 'scratch', '.github', 'node_modules']);

// Collect app source files: top-level files plus the scanned subdirectories, recursively,
// skipping vendored copies.
function collect(dir, out) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!SKIP_DIRS.has(name)) collect(p, out);
    } else if (SCAN_EXT.has(extname(name))) out.push(p);
  }
  return out;
}
const files = [];
for (const d of SCAN_DIRS) {
  const abs = join(root, d);
  try {
    if (d === '') {
      for (const name of readdirSync(root)) {
        const p = join(root, name);
        if (!statSync(p).isDirectory() && SCAN_EXT.has(extname(name))) files.push(p);
      }
    } else collect(abs, files);
  } catch { /* directory absent */ }
}

const URL_RE = /https:\/\/[^\s'"`<>)\\]+/g;
const found = new Map(); // host -> Set of "rel: url"
const problems = [];
for (const file of files) {
  const rel = relative(root, file);
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(URL_RE)) {
    const url = m[0].replace(/[.,;]+$/, '');
    const host = new URL(url).host;
    if (!found.has(host)) found.set(host, new Set());
    found.get(host).add(rel + ': ' + url);
    if (host === 'esm.sh') {
      const pkg = new URL(url).pathname.slice(1); // e.g. preact@10.19.2/hooks
      if (!/^(@[^/]+\/)?[^@/]+@\d+\.\d+\.\d+/.test(pkg)) problems.push(rel + ': unpinned esm.sh import ' + url);
    }
  }
}

// docs/vendor.md must list every external host the app uses, with its pinning rule.
const provenance = readFileSync(join(root, 'docs', 'vendor.md'), 'utf8');
for (const host of found.keys()) {
  if (!provenance.includes('`' + host + '`')) problems.push('host ' + host + ' is not listed in docs/vendor.md (used by ' + [...found.get(host)][0] + ')');
}

// The import map is the app's contract for every bare specifier; each entry must be pinned.
const indexHtml = readFileSync(join(root, 'index.html'), 'utf8');
const map = indexHtml.match(/<script type="importmap">([\s\S]*?)<\/script>/);
assert(map, 'index.html must declare an import map');
for (const [spec, target] of Object.entries(JSON.parse(map[1]).imports || {})) {
  if (/^https:\/\/esm\.sh\//.test(target) && !/@\d+\.\d+\.\d+/.test(target)) problems.push('import map entry ' + spec + ' is unpinned: ' + target);
}

assert.deepEqual(problems, [], 'external pins: ' + problems.join('; '));
console.log('external pins passed: ' + files.length + ' source files, ' + found.size + ' external hosts, all listed and pinned.');
