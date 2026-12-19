// Source-text contract (PR60.2): Offline precache contract: each local asset the app loads must be listed in sw.js LOCAL_ASSETS; the list is shipped data.
// Offline coverage check (PR53.4: content-derived cache check): every local asset the app loads must be in the
// service-worker precache list (sw.js LOCAL_ASSETS). Run: node tests/sw-coverage.mjs
import assert from 'node:assert/strict';
import { readFile, writeFile, access, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => readFile(path.join(root, relative), 'utf8');

// 1. Collect the precache list from sw.js.
const sw = await read('sw.js');
const block = sw.match(/const LOCAL_ASSETS = \[([\s\S]*?)\];/);
assert(block, 'sw.js must declare LOCAL_ASSETS');
const precached = new Set([...block[1].matchAll(/'([^']+)'/g)].map(m => m[1].replace(/^\.\//, '')));

// 2. Collect every local asset path referenced by app source files.
const sourceFiles = [
  ...(await readdir(path.join(root, 'utils'))).filter(f => f.endsWith('.js')).map(f => 'utils/' + f),
  ...(await readdir(path.join(root, 'editor'))).filter(f => f.endsWith('.js')).map(f => 'editor/' + f),
  ...(await readdir(path.join(root, 'export'))).filter(f => f.endsWith('.js')).map(f => 'export/' + f),
  'app.js',
];
const referenced = new Set();
for (const file of sourceFiles) {
  const source = await read(file);
  for (const m of source.matchAll(/['"`]((?:assets|editor|utils|export)\/[^'"`\s]+\.(?:png|yaml|yml|pal|txt|wav|ogg|mp3|json|js))['"`]/g)) {
    if (!m[1].includes('${')) referenced.add(m[1]);
  }
}

// 3. Every referenced asset must exist and be precached. Stomper sheets are
// loaded by utils/assets.js, so they are checked here by name too.
const missingFromCache = [];
const missingFromDisk = [];
for (const relative of referenced) {
  try { await access(path.join(root, relative)); } catch { missingFromDisk.push(relative); continue; }
  if (!precached.has(relative)) missingFromCache.push(relative);
}
assert.deepEqual(missingFromDisk, [], 'referenced assets missing on disk');
assert.deepEqual(missingFromCache, [], 'referenced assets missing from sw.js LOCAL_ASSETS: ' + missingFromCache.join(', '));
for (const relative of precached) {
  await access(path.join(root, relative));
}

// 3b. Every app module (utils/, editor/, and the root scripts) is loaded by the
// browser's module graph, so each must be precached for offline use.
const moduleFiles = [...sourceFiles];
for (const file of await readdir(root)) if (file.endsWith('.js') && file !== 'sw.js') moduleFiles.push(file);
const uncachedModules = moduleFiles.filter(file => !precached.has(file));
assert.deepEqual(uncachedModules, [], 'app modules missing from sw.js LOCAL_ASSETS: ' + uncachedModules.join(', '));

// 4. The cache name must change whenever the precache list changes.
assert(/const CACHE_NAME = 'platformer-studio-v\d+';/.test(sw), 'sw.js CACHE_NAME must follow platformer-studio-vN');
// 5. Content check: if any precached file changed, CACHE_NAME must change too.
// The baseline (tests/sw-cache-baseline.json) stores the cache name and a hash of
// every precached file except sw.js itself. Refresh it deliberately with
// SW_BASELINE_UPDATE=1 node tests/sw-coverage.mjs after bumping CACHE_NAME.
const cacheNameMatch = sw.match(/const CACHE_NAME = '([^']+)';/);
const hasher = createHash('sha256');
for (const relative of [...precached].sort()) {
  if (relative === 'sw.js') continue;
  hasher.update(relative + '\n');
  try { hasher.update(await readFile(path.join(root, relative))); } catch { hasher.update('<missing>'); }
  hasher.update('\n');
}
const contentHash = hasher.digest('hex');
const baselinePath = path.join(root, 'tests', 'sw-cache-baseline.json');
if (process.env.SW_BASELINE_UPDATE === '1') {
  await writeFile(baselinePath, JSON.stringify({ cacheName: cacheNameMatch[1], hash: contentHash }, null, 2) + '\n');
  console.log('Wrote SW cache baseline for ' + cacheNameMatch[1]);
} else {
  // PR53.4: a bumped CACHE_NAME is the approval for a content change, so the baseline
  // refreshes itself. A content change with the same name fails and names the next cache.
  const baseline = JSON.parse(await read('tests/sw-cache-baseline.json'));
  if (baseline.hash !== contentHash) {
    if (cacheNameMatch[1] === baseline.cacheName) {
      // PR55.11: the bump is generated, not typed. SW_AUTO_BUMP=1 rewrites CACHE_NAME in sw.js.
      const next = baseline.cacheName.replace(/v(\d+)$/, (_, n) => 'v' + (Number(n) + 1));
      if (process.env.SW_AUTO_BUMP !== '1') {
        assert.fail('precached files changed since ' + baseline.cacheName + '. Run SW_AUTO_BUMP=1 node tests/sw-coverage.mjs to set CACHE_NAME to \'' + next + '\' (the baseline refreshes itself after the bump).');
      }
      const bumped = sw.replace(cacheNameMatch[0], "const CACHE_NAME = '" + next + "';");
      await writeFile(path.join(root, 'sw.js'), bumped);
      console.log('Bumped sw.js CACHE_NAME ' + cacheNameMatch[1] + ' -> ' + next);
      cacheNameMatch[1] = next;
    }
    await writeFile(baselinePath, JSON.stringify({ cacheName: cacheNameMatch[1], hash: contentHash }, null, 2) + '\n');
    console.log('SW baseline refreshed for ' + cacheNameMatch[1]);
  }
}

console.log('Service-worker coverage passed: ' + referenced.size + ' referenced local assets, ' + precached.size + ' precached entries.');
