// PR53.6: one viewport declaration. No emitted shell may define its own, and none may block pinch-zoom.
// Source-text contract (PR60.2): static scan of every emitted shell and index.html; the built game page is checked above.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import assert from 'node:assert/strict';
import { VIEWPORT_META, viewportMetaTag } from '../utils/viewport-meta.js';
import { buildHTMLGame } from '../export/html-builders.js';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');

assert.doesNotMatch(VIEWPORT_META, /maximum-scale|user-scalable/);
assert.equal(viewportMetaTag(), '<meta name="viewport" content="' + VIEWPORT_META + '"/>');

// Shared emitters must use the constant.
// Behaviour: the built game page declares the viewport exactly once, from the shared constant.
const builtPage = buildHTMLGame({ id: 'viewport', name: 'Viewport', width: 1, height: 1, tileSize: 16, layers: [], entities: [], narrativeNodes: [], project: { name: 'Viewport', levels: [], recordings: [] } }, [], null);
assert.equal(builtPage.split(viewportMetaTag()).length - 1, 1, 'built game page has exactly one viewport declaration');
assert.match(read('export/rust-export.js'), /\$\{VIEWPORT_META\}/);

// The static editor shell carries the same declaration.
const indexHtml = read('index.html');
const indexMeta = indexHtml.match(/<meta name="viewport" content="([^"]*)"/);
assert.ok(indexMeta, 'index.html has a viewport meta');
assert.equal(indexMeta[1], VIEWPORT_META, 'index.html viewport differs from VIEWPORT_META');

// Scan: only the shared module may spell out a viewport meta.
function walk(dir, out = []) {
  for (const name of readdirSync(join(root, dir))) {
    const p = join(dir, name);
    if (statSync(join(root, p)).isDirectory()) walk(p, out);
    else if (/\.(m?js|tpl|html)$/.test(name)) out.push(p);
  }
  return out;
}
const offenders = [];
for (const file of [...walk('export'), ...walk('editor'), ...walk('utils'), 'index.html']) {
  if (file === 'utils/viewport-meta.js' || file.startsWith('export/vendor/')) continue;
  const src = read(file);
  if (/name=\\?["']viewport/.test(src) && !/viewportMetaTag\(\)|\$\{VIEWPORT_META\}/.test(src) && file !== 'index.html') offenders.push(file);
  if (/maximum-scale|user-scalable\s*=\s*(no|0)/.test(src)) offenders.push(file + ' (zoom block)');
}
assert.deepEqual(offenders, [], 'shells defining their own viewport: ' + offenders.join(', '));
console.log('viewport-meta: one declaration, emitters and index.html agree');
