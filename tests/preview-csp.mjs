import assert from 'node:assert/strict';
import { buildHTMLGame } from '../export/html-builders.js';
import { createPreviewResources } from '../export/resource-lifecycle.js';

const map = { project: { name: '</script><script>alert(1)</script>', levels: [] }, tileSize: 16,
  atlas: { files: [], mapping: {} }, narrativeNodes: [{ script: 'node.visits++;' }] };
const bundle = '// fixture runtime\nconst marker = 42;';
const blobs = new Map(), revoked = [];
const resources = createPreviewResources({
  createObjectURL(blob) { const url = 'blob:https://editor.test/' + blobs.size; blobs.set(url, blob); return url; },
  revokeObjectURL(url) { revoked.push(url); }
});
const download = buildHTMLGame(map, [], bundle);
// The preview iframe is sandboxed without allow-same-origin, so a blob: script is refused.
// The preview must therefore keep the game script inline, exactly like the download.
const preview = buildHTMLGame(map, [], bundle, undefined, { scriptURLForSource: resources.createScriptURL });
const scripts = [...preview.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
assert.equal(scripts.length, 1);
assert(!/src=/.test(scripts[0][1]), 'preview script is inline, not a blob: src');
assert.equal(scripts[0][2], download.match(/<script>([\s\S]*?)<\/script>/)[1], 'preview executes the same bootstrap and project data as the download');
assert(!scripts[0][2].includes('</script>'), 'serialized project data cannot break out of the script');
assert(!/\son[a-z]+\s*=/i.test(preview.replace(scripts[0][0], '')), 'no inline event handlers in markup');
assert.equal(blobs.size, 0, 'the preview creates no script blob');
const documentURL = resources.createDocumentURL(preview);
assert.equal(await blobs.get(documentURL).text(), preview);
assert.equal(blobs.get(documentURL).type, 'text/html;charset=utf-8');
assert.equal(revoked.length, 0, 'URLs survive until modal closes, including reloads');
resources.dispose(); resources.dispose();
assert.deepEqual(revoked, [...blobs.keys()], 'document URL revoked exactly once');
assert.throws(() => resources.createDocumentURL(''), /disposed/);
const modular = buildHTMLGame(map, [], null, undefined, { scriptURLForSource() { throw Error('not used'); } });
assert.match(modular, /<script type="module" src=".\/game.js"><\/script>/);
console.log('preview-csp: preview script is inline (sandbox-safe), matches the download, and URL ownership passed');
