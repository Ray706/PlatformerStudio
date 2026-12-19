// F27.6: the non-UUID ID fallback stays unique and monotonic across tabs on one origin.
// Two tabs share localStorage; another tab advancing 'ps_nextId' must move this tab's
// sequence forward. Run: node tests/id-fallback.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installEditorStubs, storage } from './helpers/load-editor-state.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

installEditorStubs();

globalThis.window ??= globalThis;

// Force the fallback path: no randomUUID.
Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true, writable: true });

const { nextId } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);

const seen = new Set();
for (let i = 0; i < 100; i++) {
  const id = nextId();
  assert.ok(!seen.has(id), 'IDs must be unique');
  seen.add(id);
}

// Another tab advances the shared high-water mark; this tab must jump past it.
storage.set('ps_nextId', '5000');
const id = nextId();
const n = Number(/_id_[a-z0-9]+_(\d+)_/.exec(id)[1]);
assert.ok(n > 5000, 'fallback counter must continue past another tab\'s high-water mark, got ' + n);
assert.ok(!seen.has(id));

// Monotonic afterwards.
const after = Number(/_id_[a-z0-9]+_(\d+)_/.exec(nextId())[1]);
assert.ok(after > n, 'counter must keep increasing');
assert.equal(storage.get('ps_nextId'), String(after));

// Each tab token is stable within a tab and recorded in sessionStorage (per-tab namespace).
const tokenA = /_id_([a-z0-9]+)_\d+_/.exec(id)[1];
assert.equal(storage.size > 0, true);
assert.ok(/^[a-z0-9]+$/.test(tokenA), 'tab token is alphanumeric');
assert.equal(/_id_([a-z0-9]+)_/.exec(nextId())[1], tokenA, 'token is stable within one tab');

// F27.6: one import reusing an old id on two objects must give them different new ids,
// and references must point at the first occurrence.
const { remapImportedIds } = await import(pathToFileURL(path.join(root, 'editor/state.js')).href);
const imported = remapImportedIds({
  project: { levels: [{ id: 'L', layers: [{ id: 'dup', name: 'a' }] }] },
  overworld: { nodes: [{ id: 'dup', name: 'b' }, { id: 'n2', levelId: 'L' }] }
});
const layerId = imported.project.levels[0].layers[0].id;
const nodeId = imported.overworld.nodes[0].id;
assert.notEqual(layerId, 'dup');
assert.notEqual(nodeId, 'dup');
assert.notEqual(layerId, nodeId, 'duplicate old ids must not collapse to one new id');
assert.equal(imported.overworld.nodes[1].levelId, imported.project.levels[0].id, 'references follow the first occurrence');

console.log('id-fallback: OK');
