// Source-text contract (PR60.2): Static-host policy: _headers and index.html are the shipped contract, checked as text.
// Checks the static-host header rules and that index.html has no inline script.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = fileURLToPath(new URL('..', import.meta.url));
const headers = await readFile(root + '_headers', 'utf8');
const html = await readFile(root + 'index.html', 'utf8');

// Parse the rule for "/*" (the rule that applies to every route).
const lines = headers.split('\n');
const start = lines.indexOf('/*');
assert.ok(start >= 0, '_headers must have a /* rule');
const rule = {};
for (const line of lines.slice(start + 1)) {
  if (!line.startsWith('  ')) break;
  const m = line.trim().match(/^([A-Za-z-]+):\s*(.+)$/);
  if (m) rule[m[1].toLowerCase()] = m[2];
}

assert.equal(rule['cross-origin-opener-policy'], 'same-origin');
assert.equal(rule['cross-origin-embedder-policy'], 'require-corp');
assert.equal(rule['x-content-type-options'], 'nosniff', 'nosniff must be set on every route');
assert.equal(rule['referrer-policy'], 'strict-origin-when-cross-origin');

const csp = rule['content-security-policy-report-only'] ?? rule['content-security-policy'];
assert.ok(csp, 'a Content-Security-Policy (or Report-Only) header must be set');
const directives = Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).map(([name, ...v]) => [name, v]));
assert.ok(directives['default-src']?.includes("'self'"), "default-src must include 'self'");
assert.ok(directives['script-src']?.includes("'self'"), "script-src must include 'self'");
const importMaps = [...html.matchAll(/<script\b[^>]*type=["']importmap["'][^>]*>([\s\S]*?)<\/script>/gi)];
assert.equal(importMaps.length, 1, 'review CSP hashes if the import-map structure changes');
const importMapHash = "'sha256-" + createHash('sha256').update(importMaps[0][1]).digest('base64') + "'";
assert.deepEqual(directives['script-src'], ["'self'", 'https://esm.sh', "'unsafe-eval'", importMapHash], 'pin script sources; author scripts need eval and the import map needs its exact hash; no blob: script source (PR59.2)');
assert.ok(!directives['script-src'].includes('blob:'), 'PR59.2: no script loads from blob:');
assert.ok(!directives['script-src'].includes("'unsafe-inline'"), 'script-src must not allow unsafe-inline');
assert.deepEqual(directives['object-src'], ["'none'"]);
assert.deepEqual(directives['base-uri'], ["'self'"]);

// Only the hash-authorized import map may remain inline.
const inline = [...html.matchAll(/<script\b([^>]*)>/gi)].filter((m) => !/\bsrc\s*=/.test(m[1]) && !/type\s*=\s*["']importmap["']/i.test(m[1]));
assert.deepEqual(inline.map((m) => m[0]), [], 'index.html must not contain inline scripts');

console.log('security headers: nosniff, Referrer-Policy, pinned script CSP and import-map hash checked');

// Source inventory complements preview-trust's actual script-execution test.
// Only the shared entity/narrative runtime may compile project JavaScript.
async function inventory(directory) {
  const result = [];
  for (const entry of await readdir(root + directory, { withFileTypes: true })) {
    const relative = directory + '/' + entry.name;
    if (entry.isDirectory()) result.push(...await inventory(relative));
    else if (/\.(?:js|tpl)$/.test(entry.name)) result.push(relative);
  }
  return result;
}
const compilationSites = [];
for (const file of ['app.js', ...await inventory('editor'), ...await inventory('utils'), ...await inventory('export')]) {
  const source = await readFile(root + file, 'utf8');
  for (const match of source.matchAll(/\bnew\s+Function\s*\(|\beval\s*\(/g)) compilationSites.push(file);
}
assert.deepEqual(compilationSites, ['export/templates/engine.js.tpl'], 'new dynamic compilation sites require trust review');
